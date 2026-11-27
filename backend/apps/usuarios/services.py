import logging

from django.conf import settings
from django.contrib.auth.models import Group
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError
from django.core.mail import EmailMultiAlternatives
from django.db import transaction
from django.db.models import Q
from django.template.loader import render_to_string
from django.utils import timezone
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode

from apps.core.errors import ErrorNegocio, mensaje_validacion, validar_modelo
from apps.roles.services import es_administrador, es_rol_protegido

from .models import Cliente, Usuario

logger = logging.getLogger(__name__)

CAMPOS_PERFIL_CLIENTE = (
    'nombre', 'apellido', 'ci', 'celular', 'departamento', 'ciudad', 'direccion', 'latitud', 'longitud',
)


def _validar_password(password, usuario=None):
    try:
        validate_password(password, usuario)
    except ValidationError as error:
        raise ErrorNegocio(mensaje_validacion(error)) from error


def _normalizar_correo(correo):
    return (correo or '').strip().lower()


# ---------------------------------------------------------------- Autenticación

def autenticar(identificador, password):
    """Login con nombre de usuario o correo."""
    identificador = (identificador or '').strip()
    usuario = Usuario.objects.filter(Q(username__iexact=identificador) | Q(email__iexact=identificador)).first()
    if usuario is None:
        Usuario().set_password(password)  # mismo costo de tiempo que un login real
        raise ErrorNegocio('Usuario o contraseña incorrectos.')
    if not usuario.check_password(password):
        raise ErrorNegocio('Usuario o contraseña incorrectos.')
    if not usuario.is_active:
        raise ErrorNegocio('Tu cuenta está desactivada. Comunícate con la tienda.')
    usuario.last_login = timezone.now()
    usuario.save(update_fields=['last_login'])
    return usuario


@transaction.atomic
def registrar_cliente(datos):
    """Crea la cuenta (Usuario) y el perfil (Cliente) de un comprador."""
    correo = _normalizar_correo(datos.get('correo'))
    password = datos.get('password') or ''
    usuario = Usuario(username=correo, email=correo, is_staff=False)
    perfil = _aplicar_perfil(Cliente(usuario=usuario), datos)
    usuario.nombre_completo = f'{perfil.nombre} {perfil.apellido}'.strip()

    validar_modelo(usuario, exclude=['password'])
    _validar_password(password, usuario)
    usuario.set_password(password)
    usuario.save()

    perfil.usuario = usuario
    validar_modelo(perfil)
    perfil.save()
    return usuario


def _aplicar_perfil(perfil, datos):
    for campo in CAMPOS_PERFIL_CLIENTE:
        if campo in datos and datos[campo] is not None:
            valor = datos[campo]
            setattr(perfil, campo, valor.strip() if isinstance(valor, str) else valor)
    if perfil.ci == '':
        perfil.ci = None  # CI vacío no debe chocar con la restricción UNIQUE
    return perfil


@transaction.atomic
def actualizar_mi_perfil(usuario, datos):
    try:
        perfil = usuario.cliente
    except Cliente.DoesNotExist:
        raise ErrorNegocio('Tu cuenta no tiene un perfil de cliente.')
    _aplicar_perfil(perfil, datos)
    validar_modelo(perfil, exclude=['usuario'])
    perfil.save()
    return usuario


def cambiar_password(usuario, actual, nueva):
    if not usuario.check_password(actual):
        raise ErrorNegocio('La contraseña actual no es correcta.')
    _validar_password(nueva, usuario)
    usuario.set_password(nueva)
    usuario.save(update_fields=['password', 'actualizado_en'])
    return usuario


# ---------------------------------------------------------------- Olvidé mi contraseña

def solicitar_recuperacion(correo):
    """Envía el enlace para elegir una contraseña nueva.

    Responde igual exista o no la cuenta, para no revelar qué correos están registrados.
    El enlace usa el generador de tokens de Django: vence en PASSWORD_RESET_TIMEOUT y deja de servir
    en cuanto cambia la contraseña (o el último ingreso).
    """
    usuario = Usuario.objects.filter(email__iexact=_normalizar_correo(correo), is_active=True).first()
    if usuario is None or not usuario.has_usable_password():
        return True
    uid = urlsafe_base64_encode(force_bytes(usuario.pk))
    contexto = {
        'nombre': usuario.nombre_completo.split(' ')[0] or usuario.username,
        'enlace': f'{settings.FRONTEND_URL}/restablecer/{uid}/{default_token_generator.make_token(usuario)}',
        'minutos': settings.PASSWORD_RESET_TIMEOUT // 60,
    }
    correo = EmailMultiAlternatives(
        subject='Restablece tu contraseña de EMSERTEC',
        body=render_to_string('usuarios/recuperar_password.txt', contexto),
        to=[usuario.email],
    )
    correo.attach_alternative(render_to_string('usuarios/recuperar_password.html', contexto), 'text/html')
    try:
        correo.send()
    except Exception:  # el servidor de correo puede fallar: se registra, pero no se revela al usuario
        logger.exception('No se pudo enviar el correo de recuperación a %s', usuario.email)
        raise ErrorNegocio('No pudimos enviar el correo en este momento. Inténtalo de nuevo en unos minutos.') from None
    return True


def _usuario_del_enlace(uid, token):
    try:
        usuario = Usuario.objects.filter(pk=force_str(urlsafe_base64_decode(uid)), is_active=True).first()
    except (TypeError, ValueError):
        usuario = None
    if usuario is None or not default_token_generator.check_token(usuario, token):
        raise ErrorNegocio('El enlace no es válido o ya venció. Pide uno nuevo.')
    return usuario


@transaction.atomic
def restablecer_password(uid, token, nueva):
    """Fija la contraseña nueva desde el enlace del correo (el enlace deja de servir al usarlo)."""
    usuario = _usuario_del_enlace(uid, token)
    _validar_password(nueva, usuario)
    usuario.set_password(nueva)
    usuario.last_login = timezone.now()
    usuario.save(update_fields=['password', 'last_login', 'actualizado_en'])
    return usuario


# ---------------------------------------------------------------- Gestión del personal

def _contar_administradores_activos():
    return (
        Usuario.objects.filter(is_active=True)
        .filter(Q(is_superuser=True) | Q(groups__detalle__es_protegido=True))
        .distinct()
        .count()
    )


def _obtener_personal(usuario_id):
    usuario = Usuario.objects.filter(pk=usuario_id, is_staff=True).first()
    if usuario is None:
        raise ErrorNegocio('El usuario no existe.')
    return usuario


def _exigir_admin_si_objetivo_es_admin(actor, objetivo):
    if es_administrador(objetivo) and not es_administrador(actor):
        raise ErrorNegocio('Solo un administrador puede modificar a otro administrador.')


def _validar_roles(actor, roles_ids):
    ids = set(roles_ids)
    roles = list(Group.objects.filter(pk__in=ids).select_related('detalle'))
    if len(roles) != len(ids):
        raise ErrorNegocio('Alguno de los roles indicados no existe.')
    if any(es_rol_protegido(r) for r in roles) and not es_administrador(actor):
        raise ErrorNegocio('Solo un administrador puede asignar el rol Administrador.')
    return roles


@transaction.atomic
def crear_usuario(actor, datos):
    usuario = Usuario(
        nombre_completo=(datos.get('nombre_completo') or '').strip(),
        username=(datos.get('username') or '').strip(),
        email=_normalizar_correo(datos.get('correo')),
        is_staff=True,
    )
    roles = _validar_roles(actor, datos.get('roles_ids') or [])
    validar_modelo(usuario, exclude=['password'])
    _validar_password(datos.get('password') or '', usuario)
    usuario.set_password(datos['password'])
    usuario.save()
    usuario.groups.set(roles)
    return usuario


@transaction.atomic
def actualizar_usuario(actor, usuario_id, datos):
    usuario = _obtener_personal(usuario_id)
    _exigir_admin_si_objetivo_es_admin(actor, usuario)
    if datos.get('nombre_completo') is not None:
        usuario.nombre_completo = datos['nombre_completo'].strip()
    if datos.get('username') is not None:
        usuario.username = datos['username'].strip()
    if datos.get('correo') is not None:
        usuario.email = _normalizar_correo(datos['correo'])
    validar_modelo(usuario, exclude=['password'])
    if datos.get('password'):
        _validar_password(datos['password'], usuario)
        usuario.set_password(datos['password'])
    usuario.save()
    return usuario


@transaction.atomic
def asignar_roles(actor, usuario_id, roles_ids):
    usuario = _obtener_personal(usuario_id)
    _exigir_admin_si_objetivo_es_admin(actor, usuario)
    roles = _validar_roles(actor, roles_ids)

    era_admin = es_administrador(usuario)
    sigue_admin = usuario.is_superuser or any(es_rol_protegido(r) for r in roles)
    if era_admin and not sigue_admin and usuario.is_active and _contar_administradores_activos() <= 1:
        raise ErrorNegocio('No se puede quitar el rol Administrador al último administrador activo.')

    usuario.groups.set(roles)
    return usuario


@transaction.atomic
def cambiar_estado_usuario(actor, usuario_id, activo):
    usuario = _obtener_personal(usuario_id)
    if usuario.pk == actor.pk and not activo:
        raise ErrorNegocio('No puedes desactivar tu propia cuenta.')
    _exigir_admin_si_objetivo_es_admin(actor, usuario)
    if not activo and es_administrador(usuario) and _contar_administradores_activos() <= 1:
        raise ErrorNegocio('No se puede desactivar al último administrador activo.')
    usuario.is_active = activo
    usuario.save(update_fields=['is_active', 'actualizado_en'])
    return usuario


def cambiar_estado_cliente(cliente_id, activo):
    cliente = Cliente.objects.select_related('usuario').filter(pk=cliente_id).first()
    if cliente is None:
        raise ErrorNegocio('El cliente no existe.')
    cliente.usuario.is_active = activo
    cliente.usuario.save(update_fields=['is_active', 'actualizado_en'])
    return cliente
