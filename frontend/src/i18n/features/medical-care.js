// The quote, take-home record, follow-ups, complaints, reviews and the doctor's work list (components/MedicalCare.jsx).
export const en = {
  care: {
    title: 'Your treatment', quote: 'Written quote', noQuote: 'The clinic has not written a quote yet.', total: 'Total', included: 'Included', excluded: 'Not included',
    complications: 'If something goes wrong', validUntil: 'Holds until {date}', accept: 'Accept this quote', accepted: 'You accepted this quote. It will not change.', expired: 'This quote has run out. Ask for a new one.',
    record: 'Your treatment record', recordHint: 'Keep it for your dentist or doctor at home.', performed: 'Done on', doctor: 'Treated by', done: 'What was done', materials: 'Materials', maker: 'Maker', lot: 'Lot number', materialName: 'What', medicines: 'Medicines', instructions: 'Instructions', print: 'Print or save as PDF', addMaterial: 'Add a material',
    followUps: 'Check-ins', followIntro: 'Tell your clinic how you are. In an emergency see a doctor now; do not wait for a reply here.', milestones: { week1: 'After one week', month1: 'After one month', month3: 'After 3 months', month6: 'After 6 months', month12: 'After 12 months' }, opens: 'Opens {date}', yourNote: 'How are you?', send: 'Send', waiting: 'Waiting for the clinic', reply: 'Answer',
    complaints: 'Complaint', complainHint: 'We answer within 5 days.', yourComplaint: 'What went wrong?', answerBy: 'Answer due {date}', late: 'Late',
    review: 'Rate your treatment', stars: 'Stars', reviewText: 'What should others know? (optional)', thanks: 'Thank you for your review.',
    reviewsTitle: 'Patients who were treated', noReviews: 'No patient reviews yet.', average: '{average} out of 5, from {n} patients', needed: '{n} more reviews before an average is shown.',
    quoteTitle: 'Write a quote', line: 'Line', amount: 'Price in US dollars', addLine: 'Add a line', saveQuote: 'Send the quote', saveRecord: 'Save the record', sent: 'Saved. The patient has been told.',
    worklist: 'Waiting for you', needs_quote: 'Needs a quote', arriving: 'Arriving in 30 days', needs_record: 'Needs a treatment record', follow_ups: 'Check-ins to answer', needs_documents: 'Waiting for the patient’s documents', nothing: 'Nothing is waiting.',
    open: 'Open', complaintsTab: 'Complaints', noComplaints: 'No complaints.',
  },
  errors: { bad_quote: 'Say what happens if something goes wrong, and give a date within a year.', quote_changed: 'A newer quote has come. Read it first.', quote_expired: 'This quote has run out.', not_yet: 'This is not open yet.', record_too_early: 'The record can be written once the visit has started.', already_reviewed: 'You have already reviewed this trip.', not_allowed: 'You cannot do that on this trip.' },
}
export const ar = {
  care: {
    title: 'علاجك', quote: 'عرض السعر المكتوب', noQuote: 'العيادة لسا ما كتبت عرض سعر.', total: 'المجموع', included: 'مشمول', excluded: 'غير مشمول',
    complications: 'إذا صار شي غلط', validUntil: 'ساري لغاية {date}', accept: 'موافق على العرض', accepted: 'وافقت على العرض. ما رح يتغير.', expired: 'انتهت مدة العرض. اطلب واحد جديد.',
    record: 'سجل علاجك', recordHint: 'احتفظ فيه لطبيبك ببلدك.', performed: 'تاريخ العلاج', doctor: 'الطبيب المعالج', done: 'شو انعمل', materials: 'المواد', maker: 'الشركة المصنعة', lot: 'رقم التشغيلة', materialName: 'المادة', medicines: 'الأدوية', instructions: 'التعليمات', print: 'اطبع أو احفظ PDF', addMaterial: 'ضيف مادة',
    followUps: 'المتابعة', followIntro: 'خبّر عيادتك كيف صرت. بالحالة الطارئة راجع طبيب فوراً ولا تنتظر الرد هون.', milestones: { week1: 'بعد أسبوع', month1: 'بعد شهر', month3: 'بعد 3 أشهر', month6: 'بعد 6 أشهر', month12: 'بعد سنة' }, opens: 'بتفتح {date}', yourNote: 'كيف صرت؟', send: 'أرسل', waiting: 'بانتظار العيادة', reply: 'الرد',
    complaints: 'شكوى', complainHint: 'منرد خلال 5 أيام.', yourComplaint: 'شو المشكلة؟', answerBy: 'موعد الرد {date}', late: 'متأخر',
    review: 'قيّم علاجك', stars: 'النجوم', reviewText: 'شو لازم يعرفوا غيرك؟ (اختياري)', thanks: 'شكراً على تقييمك.',
    reviewsTitle: 'مرضى تعالجوا هون', noReviews: 'ما في تقييمات مرضى لسا.', average: '{average} من 5، من {n} مرضى', needed: 'تقييمات ناقصة لنعرض المعدل: {n}',
    quoteTitle: 'اكتب عرض سعر', line: 'البند', amount: 'السعر بالدولار', addLine: 'ضيف بند', saveQuote: 'أرسل العرض', saveRecord: 'احفظ السجل', sent: 'انحفظ. وتم إعلام المريض.',
    worklist: 'بانتظارك', needs_quote: 'بدها عرض سعر', arriving: 'واصلين خلال 30 يوم', needs_record: 'بدها سجل علاج', follow_ups: 'متابعات بدها رد', needs_documents: 'ناطرين أوراق المريض', nothing: 'ما في شي بانتظارك.',
    open: 'افتح', complaintsTab: 'الشكاوى', noComplaints: 'ما في شكاوى.',
  },
  errors: { bad_quote: 'اكتب شو بيصير إذا صار شي غلط، وتاريخ خلال سنة.', quote_changed: 'وصل عرض أحدث. اقرأه أولاً.', quote_expired: 'انتهت مدة العرض.', not_yet: 'لسا ما فتحت.', record_too_early: 'السجل بينكتب بعد ما تبدأ الزيارة.', already_reviewed: 'قيّمت هالرحلة من قبل.', not_allowed: 'ما فيك تعمل هيك بهالرحلة.' },
}
export const fr = {
  care: {
    title: 'Votre soin', quote: 'Devis écrit', noQuote: 'La clinique n’a pas encore rédigé de devis.', total: 'Total', included: 'Compris', excluded: 'Non compris',
    complications: 'En cas de problème', validUntil: 'Valable jusqu’au {date}', accept: 'Accepter ce devis', accepted: 'Vous avez accepté ce devis. Il ne changera pas.', expired: 'Ce devis a expiré. Demandez-en un nouveau.',
    record: 'Votre dossier de soin', recordHint: 'Gardez-le pour votre dentiste ou médecin chez vous.', performed: 'Réalisé le', doctor: 'Soigné par', done: 'Ce qui a été fait', materials: 'Matériaux', maker: 'Fabricant', lot: 'Numéro de lot', materialName: 'Quoi', medicines: 'Médicaments', instructions: 'Consignes', print: 'Imprimer ou enregistrer en PDF', addMaterial: 'Ajouter un matériau',
    followUps: 'Suivi', followIntro: 'Dites à votre clinique comment vous allez. En cas d’urgence, voyez un médecin tout de suite, n’attendez pas de réponse ici.', milestones: { week1: 'Après une semaine', month1: 'Après un mois', month3: 'Après 3 mois', month6: 'Après 6 mois', month12: 'Après 12 mois' }, opens: 'Ouvre le {date}', yourNote: 'Comment allez-vous ?', send: 'Envoyer', waiting: 'En attente de la clinique', reply: 'Réponse',
    complaints: 'Réclamation', complainHint: 'Nous répondons sous 5 jours.', yourComplaint: 'Que s’est-il passé ?', answerBy: 'Réponse attendue le {date}', late: 'En retard',
    review: 'Notez votre soin', stars: 'Étoiles', reviewText: 'Que devraient savoir les autres ? (facultatif)', thanks: 'Merci pour votre avis.',
    reviewsTitle: 'Patients soignés ici', noReviews: 'Pas encore d’avis de patients.', average: '{average} sur 5, d’après {n} patients', needed: 'Encore {n} avis avant d’afficher une moyenne.',
    quoteTitle: 'Rédiger un devis', line: 'Ligne', amount: 'Prix en dollars', addLine: 'Ajouter une ligne', saveQuote: 'Envoyer le devis', saveRecord: 'Enregistrer le dossier', sent: 'Enregistré. Le patient est prévenu.',
    worklist: 'En attente de vous', needs_quote: 'Devis à faire', arriving: 'Arrivées sous 30 jours', needs_record: 'Dossier de soin à écrire', follow_ups: 'Suivis en attente de réponse', needs_documents: 'En attente des documents du patient', nothing: 'Rien en attente.',
    open: 'Ouvrir', complaintsTab: 'Réclamations', noComplaints: 'Aucune réclamation.',
  },
  errors: { bad_quote: 'Dites ce qui se passe en cas de problème et donnez une date dans l’année.', quote_changed: 'Un devis plus récent est arrivé. Lisez-le d’abord.', quote_expired: 'Ce devis a expiré.', not_yet: 'Pas encore ouvert.', record_too_early: 'Le dossier s’écrit une fois le séjour commencé.', already_reviewed: 'Vous avez déjà noté ce séjour.', not_allowed: 'Action impossible sur ce voyage.' },
}
export const de = {
  care: {
    title: 'Ihre Behandlung', quote: 'Schriftlicher Kostenvoranschlag', noQuote: 'Die Klinik hat noch keinen Kostenvoranschlag geschrieben.', total: 'Summe', included: 'Enthalten', excluded: 'Nicht enthalten',
    complications: 'Wenn etwas schiefgeht', validUntil: 'Gültig bis {date}', accept: 'Angebot annehmen', accepted: 'Sie haben das Angebot angenommen. Es ändert sich nicht mehr.', expired: 'Dieses Angebot ist abgelaufen. Bitten Sie um ein neues.',
    record: 'Ihre Behandlungsakte', recordHint: 'Heben Sie sie für Ihren Zahnarzt oder Arzt zu Hause auf.', performed: 'Behandelt am', doctor: 'Behandelt von', done: 'Was gemacht wurde', materials: 'Materialien', maker: 'Hersteller', lot: 'Chargennummer', materialName: 'Was', medicines: 'Medikamente', instructions: 'Hinweise', print: 'Drucken oder als PDF speichern', addMaterial: 'Material hinzufügen',
    followUps: 'Nachsorge', followIntro: 'Sagen Sie Ihrer Klinik, wie es Ihnen geht. Im Notfall sofort zum Arzt, warten Sie nicht auf eine Antwort hier.', milestones: { week1: 'Nach einer Woche', month1: 'Nach einem Monat', month3: 'Nach 3 Monaten', month6: 'Nach 6 Monaten', month12: 'Nach 12 Monaten' }, opens: 'Öffnet am {date}', yourNote: 'Wie geht es Ihnen?', send: 'Senden', waiting: 'Warten auf die Klinik', reply: 'Antwort',
    complaints: 'Beschwerde', complainHint: 'Wir antworten innerhalb von 5 Tagen.', yourComplaint: 'Was ist passiert?', answerBy: 'Antwort bis {date}', late: 'Überfällig',
    review: 'Behandlung bewerten', stars: 'Sterne', reviewText: 'Was sollten andere wissen? (optional)', thanks: 'Danke für Ihre Bewertung.',
    reviewsTitle: 'Hier behandelte Patienten', noReviews: 'Noch keine Patientenbewertungen.', average: '{average} von 5, von {n} Patienten', needed: 'Für einen Durchschnitt fehlen noch Bewertungen: {n}',
    quoteTitle: 'Kostenvoranschlag schreiben', line: 'Position', amount: 'Preis in US-Dollar', addLine: 'Position hinzufügen', saveQuote: 'Angebot senden', saveRecord: 'Akte speichern', sent: 'Gespeichert. Der Patient wurde informiert.',
    worklist: 'Wartet auf Sie', needs_quote: 'Angebot fehlt', arriving: 'Ankunft in 30 Tagen', needs_record: 'Behandlungsakte fehlt', follow_ups: 'Nachsorge zu beantworten', needs_documents: 'Unterlagen des Patienten fehlen', nothing: 'Nichts offen.',
    open: 'Öffnen', complaintsTab: 'Beschwerden', noComplaints: 'Keine Beschwerden.',
  },
  errors: { bad_quote: 'Schreiben Sie, was bei Problemen passiert, und ein Datum innerhalb eines Jahres.', quote_changed: 'Ein neueres Angebot ist da. Lesen Sie es zuerst.', quote_expired: 'Dieses Angebot ist abgelaufen.', not_yet: 'Noch nicht offen.', record_too_early: 'Die Akte wird nach Beginn des Aufenthalts geschrieben.', already_reviewed: 'Sie haben diese Reise schon bewertet.', not_allowed: 'Das geht bei dieser Reise nicht.' },
}
