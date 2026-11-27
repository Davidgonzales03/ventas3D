from django.core.management.base import BaseCommand

from apps.pagos import libelula


class Command(BaseCommand):
    help = 'Pregunta a Libélula por las compras sin pagar de los últimos 2 días (para programar cada pocos minutos).'

    def handle(self, *args, **opciones):
        if not libelula.configurada():
            self.stdout.write('Libélula no está configurada.')
            return
        self.stdout.write(f'Compras revisadas: {libelula.verificar_compras_pendientes()}')
