from django.core.management.base import BaseCommand

from apps.ventas.services import expirar_pendientes, horas_para_pagar_qr


class Command(BaseCommand):
    help = 'Cancela los pedidos y preventas con pago QR no pagados dentro del plazo, y libera su stock.'

    def handle(self, *args, **options):
        ventas, preventas = expirar_pendientes()
        self.stdout.write(self.style.SUCCESS(
            f'Plazo: {horas_para_pagar_qr()} h. Pedidos cancelados: {ventas}. Preventas canceladas: {preventas}.'
        ))
