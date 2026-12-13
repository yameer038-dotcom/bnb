// Wallet payment checks shown to guests and hosts.
export default {
  en: {
    paymentLabel: 'Payment',
    paymentNames: { unpaid: 'Waiting for payment check', confirmed: 'Payment confirmed', rejected: 'Payment rejected', card: 'Card (simulated)' },
    paymentWaitHost: 'You can accept once an admin confirms the wallet payment.',
    errors: { payment_not_confirmed: 'The wallet payment is not confirmed yet.' },
  },
  ar: {
    paymentLabel: 'الدفع',
    paymentNames: { unpaid: 'بانتظار التحقق من الدفع', confirmed: 'تم تأكيد الدفع', rejected: 'تم رفض الدفع', card: 'بطاقة (تجريبي)' },
    paymentWaitHost: 'يمكنك القبول بعد أن يؤكد المشرف الدفع عبر المحفظة.',
    errors: { payment_not_confirmed: 'لم يتم تأكيد الدفع عبر المحفظة بعد.' },
  },
  fr: {
    paymentLabel: 'Paiement',
    paymentNames: { unpaid: 'Paiement en cours de vérification', confirmed: 'Paiement confirmé', rejected: 'Paiement refusé', card: 'Carte (simulé)' },
    paymentWaitHost: "Vous pourrez accepter dès qu'un administrateur aura confirmé le paiement.",
    errors: { payment_not_confirmed: "Le paiement par portefeuille n'est pas encore confirmé." },
  },
  de: {
    paymentLabel: 'Zahlung',
    paymentNames: { unpaid: 'Zahlung wird geprüft', confirmed: 'Zahlung bestätigt', rejected: 'Zahlung abgelehnt', card: 'Karte (simuliert)' },
    paymentWaitHost: 'Sie können annehmen, sobald ein Administrator die Wallet-Zahlung bestätigt hat.',
    errors: { payment_not_confirmed: 'Die Wallet-Zahlung ist noch nicht bestätigt.' },
  },
}
