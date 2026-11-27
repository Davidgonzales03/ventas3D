from django.core.validators import FileExtensionValidator, MaxValueValidator, MinValueValidator, RegexValidator
from django.db import models
from django.db.models import Q
from django.utils.text import slugify

from apps.core.models import ModeloBase


def _slug_unico(instancia, texto):
    base = slugify(texto)[:150] or 'item'
    slug, n = base, 2
    modelo = type(instancia)
    while modelo.objects.filter(slug=slug).exclude(pk=instancia.pk).exists():
        slug = f'{base}-{n}'
        n += 1
    return slug


class Categoria(ModeloBase):
    id = models.BigAutoField(primary_key=True, db_column='id_categoria')
    nombre = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(max_length=160, unique=True, blank=True)
    descripcion = models.CharField('descripción', max_length=255, blank=True)
    activo = models.BooleanField(default=True)

    class Meta:
        db_table = 'categoria'
        verbose_name = 'categoría'
        verbose_name_plural = 'categorías'
        ordering = ['nombre']

    def __str__(self):
        return self.nombre

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = _slug_unico(self, self.nombre)
        super().save(*args, **kwargs)


class Marca(ModeloBase):
    id = models.BigAutoField(primary_key=True, db_column='id_marca')
    nombre = models.CharField(max_length=100, unique=True)
    origen = models.CharField(max_length=100, blank=True)
    web = models.URLField(max_length=255, blank=True)
    logo = models.ImageField(upload_to='marcas/', null=True, blank=True)
    activo = models.BooleanField(default=True)

    class Meta:
        db_table = 'marca'
        verbose_name = 'marca'
        verbose_name_plural = 'marcas'
        ordering = ['nombre']

    def __str__(self):
        return self.nombre


class UnidadMedida(ModeloBase):
    id = models.BigAutoField(primary_key=True, db_column='id_medida')
    nombre = models.CharField(max_length=50, unique=True)
    abreviatura = models.CharField(max_length=10, unique=True)
    activo = models.BooleanField(default=True)

    class Meta:
        db_table = 'unidad_medida'
        verbose_name = 'unidad de medida'
        verbose_name_plural = 'unidades de medida'
        ordering = ['nombre']

    def __str__(self):
        return f'{self.nombre} ({self.abreviatura})'


class Producto(ModeloBase):
    class Estado(models.TextChoices):
        ACTIVO = 'ACTIVO', 'Activo'
        INACTIVO = 'INACTIVO', 'Inactivo'

    id = models.BigAutoField(primary_key=True, db_column='id_producto')
    codigo = models.CharField('código', max_length=50, unique=True)
    nombre = models.CharField(max_length=150)
    slug = models.SlugField(max_length=160, unique=True, blank=True)
    modelo = models.CharField(max_length=100, blank=True)
    descripcion = models.TextField('descripción', blank=True)
    # Lista (y no diccionario) porque jsonb no conserva el orden de las claves
    especificaciones = models.JSONField(
        default=list,
        blank=True,
        help_text='Ficha técnica en orden, p. ej. [{"nombre": "Procesador", "valor": "Intel i7"}]',
    )
    garantia_meses = models.PositiveSmallIntegerField('garantía (meses)', default=0)
    estado = models.CharField(max_length=20, choices=Estado.choices, default=Estado.ACTIVO)
    precio_venta = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(0)])
    precio_compra = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True, validators=[MinValueValidator(0)]
    )
    imagen = models.ImageField('imagen principal', upload_to='productos/imagenes/', null=True, blank=True)
    destacado = models.BooleanField(default=False)
    es_preventa = models.BooleanField('en preventa', default=False)
    fecha_lanzamiento = models.DateField(null=True, blank=True)
    categoria = models.ForeignKey(
        Categoria, on_delete=models.PROTECT, related_name='productos', db_column='id_categoria'
    )
    marca = models.ForeignKey(Marca, on_delete=models.PROTECT, related_name='productos', db_column='id_marca')
    unidad_medida = models.ForeignKey(
        UnidadMedida, on_delete=models.PROTECT, related_name='productos', db_column='id_medida'
    )

    class Meta:
        db_table = 'producto'
        verbose_name = 'producto'
        verbose_name_plural = 'productos'
        ordering = ['nombre']
        constraints = [
            models.CheckConstraint(condition=Q(precio_venta__gte=0), name='ck_producto_precio_venta'),
            models.CheckConstraint(
                condition=Q(precio_compra__isnull=True) | Q(precio_compra__gte=0),
                name='ck_producto_precio_compra',
            ),
        ]

    def __str__(self):
        return f'{self.codigo} - {self.nombre}'

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = _slug_unico(self, self.nombre)
        super().save(*args, **kwargs)


class ProductoImagen(ModeloBase):
    """Galería de imágenes adicionales del producto."""

    id = models.BigAutoField(primary_key=True, db_column='id_producto_imagen')
    producto = models.ForeignKey(
        Producto, on_delete=models.CASCADE, related_name='imagenes', db_column='id_producto'
    )
    imagen = models.ImageField(upload_to='productos/galeria/')
    texto_alternativo = models.CharField(max_length=150, blank=True)
    orden = models.PositiveSmallIntegerField(default=0)

    class Meta:
        db_table = 'producto_imagen'
        verbose_name = 'imagen de producto'
        verbose_name_plural = 'imágenes de producto'
        ordering = ['producto', 'orden', 'id']

    def __str__(self):
        return f'Imagen {self.orden} de {self.producto}'


class Modelo3D(ModeloBase):
    """Archivo GLB que se muestra en el visor 3D de la ficha del producto."""

    class Entorno(models.TextChoices):
        # Presets de iluminación HDR del visor (drei <Environment preset=...>)
        STUDIO = 'studio', 'Estudio'
        CITY = 'city', 'Ciudad'
        WAREHOUSE = 'warehouse', 'Almacén'
        APARTMENT = 'apartment', 'Departamento'
        LOBBY = 'lobby', 'Lobby'
        NIGHT = 'night', 'Noche'
        SUNSET = 'sunset', 'Atardecer'

    id = models.BigAutoField(primary_key=True, db_column='id_modelo3d')
    producto = models.OneToOneField(
        Producto, on_delete=models.CASCADE, related_name='modelo3d', db_column='id_producto'
    )
    archivo_glb = models.FileField(
        'archivo GLB', upload_to='productos/modelos3d/', validators=[FileExtensionValidator(['glb'])]
    )
    poster = models.ImageField(
        upload_to='productos/posters/', null=True, blank=True, help_text='Se muestra mientras carga el 3D'
    )
    peso_bytes = models.PositiveBigIntegerField(default=0, editable=False)
    escala = models.DecimalField(max_digits=6, decimal_places=3, default=1, validators=[MinValueValidator(0.001)])
    auto_rotar = models.BooleanField(default=True)
    velocidad_rotacion = models.DecimalField(
        max_digits=4, decimal_places=2, default=1, validators=[MinValueValidator(0), MaxValueValidator(10)]
    )
    entorno = models.CharField(max_length=20, choices=Entorno.choices, default=Entorno.STUDIO)
    color_fondo = models.CharField(
        max_length=9,
        default='#f5f5f7',
        validators=[RegexValidator(r'^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$', 'Usa un color hexadecimal, p. ej. #f5f5f7.')],
    )
    intensidad_luz = models.DecimalField(
        max_digits=4, decimal_places=2, default=1, validators=[MinValueValidator(0), MaxValueValidator(10)]
    )
    activo = models.BooleanField(default=True, help_text='Si está inactivo, la tienda muestra solo las imágenes')
    # Créditos del modelo (obligatorio mostrarlos cuando la licencia es CC BY)
    autor = models.CharField(max_length=150, blank=True)
    licencia = models.CharField(max_length=50, blank=True)
    fuente_url = models.URLField('URL de origen', max_length=255, blank=True)

    class Meta:
        db_table = 'modelo3d'
        verbose_name = 'modelo 3D'
        verbose_name_plural = 'modelos 3D'

    def __str__(self):
        return f'Modelo 3D de {self.producto}'

    def save(self, *args, **kwargs):
        if self.archivo_glb:
            self.peso_bytes = self.archivo_glb.size
        super().save(*args, **kwargs)
