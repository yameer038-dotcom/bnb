// The trip coordinator on a medical trip, and the tap-to-accept page (components/Coordinator.jsx).
export const en = {
  co: {
    title: 'Book my stay and rides', intro: 'One confirmation sends every request. Each host and driver answers on their own.', parts: { stay: 'Stay', arrival: 'Ride from the airport', departure: 'Ride to the airport', there: 'Ride to the clinic', back: 'Ride back from the clinic' },
    state: { none: 'Not sent yet', pending: 'Waiting for an answer', accepted: 'Accepted', declined: 'Said no', cancelled: 'Cancelled', expired: 'No answer in time' },
    nobody: 'Nobody else is free. Ask us.', instead: 'Offered instead', arrivalTime: 'Your plane lands at', departureTime: 'Leave for the airport at', clinicTime: 'Leave for the clinic at', backTime: 'Come back at',
    total: 'These requests', send: 'Send {n} requests', sending: 'Sending…', someFailed: 'Some were not sent:', allSent: 'Everything is sent. We show each answer here.',
    respondTitle: 'A request for you', who: '{n} people', accept: 'Accept', decline: 'Decline', accepted: 'You accepted it. Thank you.', declined: 'You declined it.', closed: 'This request is already answered.', checking: 'The payment is still being checked. You can accept once it is confirmed.',
    linksTab: 'Waiting answers', linksIntro: 'Send each link to the host or driver by any way that reaches them. It works without signing in.', copy: 'Copy the link', copied: 'Copied', noOwner: 'No owner account: answer it yourself.', nothing: 'No request is waiting.',
  },
  errors: { offer_changed: 'What is free has changed. Look again, then send.', link_not_valid: 'This link no longer works.' },
}
export const ar = {
  co: {
    title: 'احجزلي الإقامة والتوصيلات', intro: 'بتأكيد واحد منبعت كل الطلبات. كل مضيف وسائق بيرد لحاله.', parts: { stay: 'الإقامة', arrival: 'توصيلة من المطار', departure: 'توصيلة للمطار', there: 'توصيلة للعيادة', back: 'رجعة من العيادة' },
    state: { none: 'لسا ما انبعت', pending: 'بانتظار الرد', accepted: 'انقبل', declined: 'اعتذر', cancelled: 'انلغى', expired: 'ما رد بالوقت' },
    nobody: 'ما في حدا غيره فاضي. راسلنا.', instead: 'البديل المقترح', arrivalTime: 'طيارتك بتوصل الساعة', departureTime: 'الانطلاق للمطار الساعة', clinicTime: 'الانطلاق للعيادة الساعة', backTime: 'الرجعة الساعة',
    total: 'مجموع هالطلبات', send: 'أرسل {n} طلبات', sending: 'عم نبعت…', someFailed: 'في طلبات ما انبعتت:', allSent: 'كلشي انبعت. منعرض كل رد هون.',
    respondTitle: 'في طلب إلك', who: 'عدد الأشخاص: {n}', accept: 'قبول', decline: 'اعتذار', accepted: 'قبلت الطلب. شكراً.', declined: 'اعتذرت عن الطلب.', closed: 'هالطلب انرد عليه من قبل.', checking: 'الدفعة لسا عم تنفحص. فيك تقبل بعد ما تتأكد.',
    linksTab: 'ردود بالانتظار', linksIntro: 'ابعت كل رابط للمضيف أو السائق بأي طريقة بتوصله. بيشتغل بلا تسجيل دخول.', copy: 'انسخ الرابط', copied: 'انتسخ', noOwner: 'ما في حساب صاحب: رد عليه بنفسك.', nothing: 'ما في طلبات بالانتظار.',
  },
  errors: { offer_changed: 'تغيّر المتاح. راجع من جديد ثم أرسل.', link_not_valid: 'هالرابط ما عاد يشتغل.' },
}
export const fr = {
  co: {
    title: 'Réserver mon logement et mes trajets', intro: 'Une seule confirmation envoie toutes les demandes. Chaque hôte et chauffeur répond de son côté.', parts: { stay: 'Logement', arrival: 'Trajet depuis l’aéroport', departure: 'Trajet vers l’aéroport', there: 'Trajet vers la clinique', back: 'Retour de la clinique' },
    state: { none: 'Pas encore envoyée', pending: 'En attente de réponse', accepted: 'Acceptée', declined: 'Refusée', cancelled: 'Annulée', expired: 'Sans réponse à temps' },
    nobody: 'Personne d’autre n’est libre. Contactez-nous.', instead: 'Proposé à la place', arrivalTime: 'Votre avion atterrit à', departureTime: 'Départ pour l’aéroport à', clinicTime: 'Départ pour la clinique à', backTime: 'Retour à',
    total: 'Ces demandes', send: 'Envoyer {n} demandes', sending: 'Envoi…', someFailed: 'Certaines n’ont pas été envoyées :', allSent: 'Tout est envoyé. Les réponses s’affichent ici.',
    respondTitle: 'Une demande pour vous', who: '{n} personnes', accept: 'Accepter', decline: 'Refuser', accepted: 'Vous avez accepté. Merci.', declined: 'Vous avez refusé.', closed: 'Cette demande a déjà reçu une réponse.', checking: 'Le paiement est en cours de vérification. Vous pourrez accepter une fois confirmé.',
    linksTab: 'Réponses attendues', linksIntro: 'Envoyez chaque lien à l’hôte ou au chauffeur par le moyen qui l’atteint. Il marche sans connexion.', copy: 'Copier le lien', copied: 'Copié', noOwner: 'Pas de compte propriétaire : répondez vous-même.', nothing: 'Aucune demande en attente.',
  },
  errors: { offer_changed: 'Les disponibilités ont changé. Vérifiez, puis envoyez.', link_not_valid: 'Ce lien ne fonctionne plus.' },
}
export const de = {
  co: {
    title: 'Unterkunft und Fahrten buchen', intro: 'Eine Bestätigung sendet alle Anfragen. Jeder Gastgeber und Fahrer antwortet selbst.', parts: { stay: 'Unterkunft', arrival: 'Fahrt vom Flughafen', departure: 'Fahrt zum Flughafen', there: 'Fahrt zur Klinik', back: 'Rückfahrt von der Klinik' },
    state: { none: 'Noch nicht gesendet', pending: 'Wartet auf Antwort', accepted: 'Angenommen', declined: 'Abgesagt', cancelled: 'Storniert', expired: 'Keine Antwort in der Zeit' },
    nobody: 'Sonst ist niemand frei. Fragen Sie uns.', instead: 'Stattdessen angeboten', arrivalTime: 'Ihr Flug landet um', departureTime: 'Abfahrt zum Flughafen um', clinicTime: 'Abfahrt zur Klinik um', backTime: 'Rückfahrt um',
    total: 'Diese Anfragen', send: '{n} Anfragen senden', sending: 'Wird gesendet…', someFailed: 'Nicht gesendet wurden:', allSent: 'Alles ist gesendet. Jede Antwort erscheint hier.',
    respondTitle: 'Eine Anfrage für Sie', who: '{n} Personen', accept: 'Annehmen', decline: 'Ablehnen', accepted: 'Sie haben angenommen. Danke.', declined: 'Sie haben abgelehnt.', closed: 'Diese Anfrage wurde schon beantwortet.', checking: 'Die Zahlung wird noch geprüft. Sie können annehmen, sobald sie bestätigt ist.',
    linksTab: 'Offene Antworten', linksIntro: 'Schicken Sie jeden Link an Gastgeber oder Fahrer auf dem Weg, der sie erreicht. Er funktioniert ohne Anmeldung.', copy: 'Link kopieren', copied: 'Kopiert', noOwner: 'Kein Besitzerkonto: selbst beantworten.', nothing: 'Keine Anfrage wartet.',
  },
  errors: { offer_changed: 'Die Verfügbarkeit hat sich geändert. Prüfen Sie erneut und senden Sie dann.', link_not_valid: 'Dieser Link funktioniert nicht mehr.' },
}
