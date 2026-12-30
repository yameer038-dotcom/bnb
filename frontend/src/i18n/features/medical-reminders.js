// Medical reminders, missing documents and the quote draft (components/MedicalReminders.jsx, MedicalCare.jsx).
export const en = {
  remind: {
    tab: 'Reminders', about: 'Reminders go out by themselves every half hour, once each. A message holds the trip number only, nothing about health.',
    run: 'Send due reminders now', sentNow: 'Sent: {n}', waiting: 'Trips waiting for documents', noneWaiting: 'No trip is waiting for documents.', history: 'Last reminders sent', noneSent: 'Nothing has been sent yet.',
    states: { none: 'nothing added yet', asked: 'the doctor asked for more' },
    documents: { none: 'The clinic needs your documents before it can answer. Add a report, X-ray or photo under your medical reports.', asked: 'The doctor asked for more. Add it under your medical reports.' },
    kinds: { followup: 'Patient: check-in is open', arrival: 'Patient: trip starts soon', quote: 'Patient: quote runs out soon', documents: 'Patient: documents missing', clinic_quote: 'Clinic: quote waiting', clinic_followup: 'Clinic: check-in unanswered', clinic_record: 'Clinic: record missing' },
    draft: 'Start from the price list', from: { price_list: 'Filled with the price the patient was shown, and your clinic’s last wording for this treatment. Check every line before you send it.', this_trip: 'Filled from the last quote on this trip. Change what you need and send it.' },
  },
}
export const ar = {
  remind: {
    tab: 'التذكيرات', about: 'التذكيرات بتنبعت لحالها كل نص ساعة، وكل تذكير مرة وحدة. الرسالة فيها رقم الرحلة بس، وما فيها شي عن الصحة.',
    run: 'ابعت التذكيرات المستحقة هلق', sentNow: 'انبعت: {n}', waiting: 'رحلات ناطرة أوراق', noneWaiting: 'ما في رحلة ناطرة أوراق.', history: 'آخر التذكيرات', noneSent: 'لسا ما انبعت شي.',
    states: { none: 'لسا ما انضاف شي', asked: 'الطبيب طلب شي زيادة' },
    documents: { none: 'العيادة بدها أوراقك قبل ما ترد. ضيف تقرير أو صورة أشعة أو صورة عادية ضمن تقاريرك الطبية.', asked: 'الطبيب طلب شي زيادة. ضيفه ضمن تقاريرك الطبية.' },
    kinds: { followup: 'المريض: المتابعة انفتحت', arrival: 'المريض: الرحلة قربت', quote: 'المريض: العرض قرب يخلص', documents: 'المريض: أوراق ناقصة', clinic_quote: 'العيادة: عرض سعر مطلوب', clinic_followup: 'العيادة: متابعة بلا رد', clinic_record: 'العيادة: سجل ناقص' },
    draft: 'عبّي من قائمة الأسعار', from: { price_list: 'تعبّى بالسعر يلي شافه المريض، وبنفس صياغة آخر عرض لعيادتكم لهالعلاج. راجع كل سطر قبل ما تبعته.', this_trip: 'تعبّى من آخر عرض على هالرحلة. عدّل يلي بدك ياه وابعته.' },
  },
}
export const fr = {
  remind: {
    tab: 'Rappels', about: 'Les rappels partent d’eux-mêmes toutes les demi-heures, une fois chacun. Un message contient le numéro du voyage seulement, rien sur la santé.',
    run: 'Envoyer les rappels dus', sentNow: 'Envoyés : {n}', waiting: 'Voyages en attente de documents', noneWaiting: 'Aucun voyage n’attend de documents.', history: 'Derniers rappels envoyés', noneSent: 'Rien n’a encore été envoyé.',
    states: { none: 'rien d’ajouté', asked: 'le médecin a demandé un complément' },
    documents: { none: 'La clinique a besoin de vos documents avant de répondre. Ajoutez un compte rendu, une radio ou une photo dans vos rapports médicaux.', asked: 'Le médecin a demandé un complément. Ajoutez-le dans vos rapports médicaux.' },
    kinds: { followup: 'Patient : suivi ouvert', arrival: 'Patient : voyage proche', quote: 'Patient : devis bientôt expiré', documents: 'Patient : documents manquants', clinic_quote: 'Clinique : devis attendu', clinic_followup: 'Clinique : suivi sans réponse', clinic_record: 'Clinique : dossier manquant' },
    draft: 'Partir de la liste des prix', from: { price_list: 'Rempli avec le prix montré au patient et la dernière formulation de votre clinique pour ce soin. Vérifiez chaque ligne avant d’envoyer.', this_trip: 'Rempli d’après le dernier devis de ce voyage. Modifiez puis envoyez.' },
  },
}
export const de = {
  remind: {
    tab: 'Erinnerungen', about: 'Erinnerungen gehen alle halbe Stunde von selbst hinaus, jede nur einmal. Eine Nachricht enthält nur die Reisenummer, nichts zur Gesundheit.',
    run: 'Fällige Erinnerungen jetzt senden', sentNow: 'Gesendet: {n}', waiting: 'Reisen, denen Unterlagen fehlen', noneWaiting: 'Keine Reise wartet auf Unterlagen.', history: 'Zuletzt gesendet', noneSent: 'Noch nichts gesendet.',
    states: { none: 'noch nichts hinzugefügt', asked: 'der Arzt bittet um mehr' },
    documents: { none: 'Die Klinik braucht Ihre Unterlagen, bevor sie antworten kann. Fügen Sie einen Bericht, ein Röntgenbild oder ein Foto bei Ihren Befunden hinzu.', asked: 'Der Arzt bittet um mehr. Fügen Sie es bei Ihren Befunden hinzu.' },
    kinds: { followup: 'Patient: Nachkontrolle offen', arrival: 'Patient: Reise beginnt bald', quote: 'Patient: Angebot läuft aus', documents: 'Patient: Unterlagen fehlen', clinic_quote: 'Klinik: Angebot fehlt', clinic_followup: 'Klinik: Nachkontrolle ohne Antwort', clinic_record: 'Klinik: Behandlungsbericht fehlt' },
    draft: 'Aus der Preisliste vorausfüllen', from: { price_list: 'Ausgefüllt mit dem Preis, den der Patient gesehen hat, und der letzten Formulierung Ihrer Klinik für diese Behandlung. Prüfen Sie jede Zeile vor dem Senden.', this_trip: 'Ausgefüllt aus dem letzten Angebot dieser Reise. Ändern Sie, was nötig ist, und senden Sie es.' },
  },
}
