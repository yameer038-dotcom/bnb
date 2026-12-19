// Wallet payment checks shown to guests and hosts.
export default {
  en: {
    paymentLabel: 'Payment',
    paymentNames: { unpaid: 'Waiting for payment check', confirmed: 'Payment confirmed', rejected: 'Payment rejected', card: 'Card (simulated)' },
    paymentWaitHost: 'You can accept once an admin confirms the wallet payment.',
    paymentRejectedNote: 'We could not find your transfer. Check the transaction number on your receipt and send it again.',
    resendLabel: 'Transaction number',
    resendButton: 'Send the number again',
    errors: { cannot_resend: 'This payment cannot be sent again.', payment_not_confirmed: 'The wallet payment is not confirmed yet.' },
  },
  ar: {
    paymentLabel: 'الدفع',
    paymentNames: { unpaid: 'بانتظار التحقق من الدفع', confirmed: 'تم تأكيد الدفع', rejected: 'تم رفض الدفع', card: 'بطاقة (تجريبي)' },
    paymentWaitHost: 'يمكنك القبول بعد أن يؤكد المشرف الدفع عبر المحفظة.',
    paymentRejectedNote: 'ما لقينا تحويلك. تأكد من رقم العملية على الإيصال وأرسله من جديد.',
    resendLabel: 'رقم العملية',
    resendButton: 'أرسل الرقم من جديد',
    errors: { cannot_resend: 'ما بينفع تعيد إرسال هذه الدفعة.', payment_not_confirmed: 'لم يتم تأكيد الدفع عبر المحفظة بعد.' },
  },
  fr: {
    paymentLabel: 'Paiement',
    paymentNames: { unpaid: 'Paiement en cours de vérification', confirmed: 'Paiement confirmé', rejected: 'Paiement refusé', card: 'Carte (simulé)' },
    paymentWaitHost: "Vous pourrez accepter dès qu'un administrateur aura confirmé le paiement.",
    paymentRejectedNote: "Nous n'avons pas retrouvé votre virement. Vérifiez le numéro de transaction sur votre reçu et renvoyez-le.",
    resendLabel: 'Numéro de transaction',
    resendButton: 'Renvoyer le numéro',
    errors: { cannot_resend: 'Ce paiement ne peut pas être renvoyé.', payment_not_confirmed: "Le paiement par portefeuille n'est pas encore confirmé." },
  },
  de: {
    paymentLabel: 'Zahlung',
    paymentNames: { unpaid: 'Zahlung wird geprüft', confirmed: 'Zahlung bestätigt', rejected: 'Zahlung abgelehnt', card: 'Karte (simuliert)' },
    paymentWaitHost: 'Sie können annehmen, sobald ein Administrator die Wallet-Zahlung bestätigt hat.',
    paymentRejectedNote: 'Wir konnten Ihre Überweisung nicht finden. Prüfen Sie die Transaktionsnummer auf Ihrem Beleg und senden Sie sie erneut.',
    resendLabel: 'Transaktionsnummer',
    resendButton: 'Nummer erneut senden',
    errors: { cannot_resend: 'Diese Zahlung kann nicht erneut gesendet werden.', payment_not_confirmed: 'Die Wallet-Zahlung ist noch nicht bestätigt.' },
  },
}
