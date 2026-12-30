// Restaurants: the list, one restaurant's table form, and the owner's listings.
export const en = {
  rs: {
    title: 'Restaurants', intro: 'Reserve a table. Nothing to pay until you eat.', one: 'Restaurant', cuisine: 'Food', anyCuisine: 'All food',
    cuisines: { syrian: 'Syrian', grill: 'Grill', seafood: 'Seafood', cafe: 'Cafe', sweets: 'Sweets', international: 'International' },
    none: 'No restaurant matches. Change the city, the day or the number of people.', perPerson: 'About {price} a person', hours: 'Open {from} to {to}',
    all: 'All restaurants', date: 'Date', time: 'Time', people: 'People', note: 'Anything they should know (optional)',
    noTimes: 'No table is free that day. Try another day or fewer people.', reserve: 'Reserve the table', sent: 'Request sent. The restaurant answers, and you will see it in your bookings.',
    free: 'Free to reserve. The meal is paid at the restaurant.', estimate: 'About {price} for {n}', seeBookings: 'See your bookings',
    yours: 'Your restaurants', add: 'Add a restaurant', edit: 'Edit the restaurant', noneYet: 'You have no restaurant yet.',
    name: 'Name', where: 'Street or quarter', opens: 'Opens', closes: 'Closes', seats: 'Seats at one time', price: 'Typical price a person, in US dollars',
    closed: 'Closed on', family: 'Good for children', atTable: 'Table for {n}',
    offer: { title: 'Restaurant or cafe', about: 'Take table reservations.' },
  },
  errors: { restaurant_hours: 'It must close at least an hour after it opens.', already_reserved: 'You already have a table request there at that time.', restaurant_not_found: 'This restaurant is not listed any more.', no_table: 'No table is free at that time.', closed_that_day: 'The restaurant is closed that day.', not_at_that_time: 'No tables at that time. Choose another.' },
}
export const ar = {
  rs: {
    title: 'المطاعم', intro: 'احجز طاولة. ما بتدفع شي قبل ما تاكل.', one: 'مطعم', cuisine: 'نوع الأكل', anyCuisine: 'كل الأنواع',
    cuisines: { syrian: 'أكل شامي', grill: 'مشاوي', seafood: 'سمك وبحريات', cafe: 'قهوة', sweets: 'حلويات', international: 'أكل عالمي' },
    none: 'ما في مطعم مناسب. غيّر المدينة أو اليوم أو العدد.', perPerson: 'تقريباً {price} للشخص', hours: 'فاتح من {from} لـ {to}',
    all: 'كل المطاعم', date: 'التاريخ', time: 'الساعة', people: 'عدد الأشخاص', note: 'شي لازم يعرفوه (اختياري)',
    noTimes: 'ما في طاولة فاضية بهاليوم. جرّب يوم تاني أو عدد أقل.', reserve: 'احجز الطاولة', sent: 'انبعت الطلب. المطعم بيرد، وبتشوفه بحجوزاتك.',
    free: 'الحجز ببلاش. الأكل بتدفعه بالمطعم.', estimate: 'تقريباً {price} لـ {n}', seeBookings: 'شوف حجوزاتك',
    yours: 'مطاعمك', add: 'ضيف مطعم', edit: 'عدّل المطعم', noneYet: 'ما عندك مطعم لسا.',
    name: 'الاسم', where: 'الشارع أو الحي', opens: 'بيفتح', closes: 'بيسكّر', seats: 'عدد الكراسي بنفس الوقت', price: 'السعر المعتاد للشخص، بالدولار',
    closed: 'مسكّر يوم', family: 'مناسب للأطفال', atTable: 'طاولة لـ {n}',
    offer: { title: 'مطعم أو قهوة', about: 'استقبل حجوزات الطاولات.' },
  },
  errors: { restaurant_hours: 'لازم يسكّر بعد ساعة على الأقل من الفتح.', already_reserved: 'عندك طلب طاولة هنيك بنفس الساعة.', restaurant_not_found: 'هالمطعم ما عاد معروض.', no_table: 'ما في طاولة فاضية بهالساعة.', closed_that_day: 'المطعم مسكّر بهاليوم.', not_at_that_time: 'ما في حجز بهالساعة. اختار غيرها.' },
}
export const fr = {
  rs: {
    title: 'Restaurants', intro: 'Réservez une table. Rien à payer avant le repas.', one: 'Restaurant', cuisine: 'Cuisine', anyCuisine: 'Toutes les cuisines',
    cuisines: { syrian: 'Syrienne', grill: 'Grillades', seafood: 'Poisson', cafe: 'Café', sweets: 'Douceurs', international: 'Internationale' },
    none: 'Aucun restaurant ne correspond. Changez la ville, le jour ou le nombre de personnes.', perPerson: 'Environ {price} par personne', hours: 'Ouvert de {from} à {to}',
    all: 'Tous les restaurants', date: 'Date', time: 'Heure', people: 'Personnes', note: 'À leur signaler (facultatif)',
    noTimes: 'Aucune table libre ce jour-là. Essayez un autre jour ou moins de personnes.', reserve: 'Réserver la table', sent: 'Demande envoyée. Le restaurant répond, et vous le verrez dans vos réservations.',
    free: 'Réservation gratuite. Le repas se paie au restaurant.', estimate: 'Environ {price} pour {n}', seeBookings: 'Voir vos réservations',
    yours: 'Vos restaurants', add: 'Ajouter un restaurant', edit: 'Modifier le restaurant', noneYet: 'Vous n’avez pas encore de restaurant.',
    name: 'Nom', where: 'Rue ou quartier', opens: 'Ouvre à', closes: 'Ferme à', seats: 'Places en même temps', price: 'Prix habituel par personne, en dollars',
    closed: 'Fermé le', family: 'Convient aux enfants', atTable: 'Table pour {n}',
    offer: { title: 'Restaurant ou café', about: 'Recevez des réservations de table.' },
  },
  errors: { restaurant_hours: 'La fermeture doit être au moins une heure après l’ouverture.', already_reserved: 'Vous avez déjà une demande de table là-bas à cette heure.', restaurant_not_found: 'Ce restaurant n’est plus proposé.', no_table: 'Aucune table libre à cette heure.', closed_that_day: 'Le restaurant est fermé ce jour-là.', not_at_that_time: 'Pas de réservation à cette heure. Choisissez-en une autre.' },
}
export const de = {
  rs: {
    title: 'Restaurants', intro: 'Reservieren Sie einen Tisch. Bezahlt wird erst beim Essen.', one: 'Restaurant', cuisine: 'Küche', anyCuisine: 'Jede Küche',
    cuisines: { syrian: 'Syrisch', grill: 'Grill', seafood: 'Fisch', cafe: 'Café', sweets: 'Süßes', international: 'International' },
    none: 'Kein Restaurant passt. Ändern Sie Stadt, Tag oder Personenzahl.', perPerson: 'Etwa {price} pro Person', hours: 'Geöffnet {from} bis {to}',
    all: 'Alle Restaurants', date: 'Datum', time: 'Uhrzeit', people: 'Personen', note: 'Was sie wissen sollten (optional)',
    noTimes: 'An diesem Tag ist kein Tisch frei. Versuchen Sie einen anderen Tag oder weniger Personen.', reserve: 'Tisch reservieren', sent: 'Anfrage gesendet. Das Restaurant antwortet, und Sie sehen es unter Ihren Buchungen.',
    free: 'Reservieren ist kostenlos. Das Essen wird im Restaurant bezahlt.', estimate: 'Etwa {price} für {n}', seeBookings: 'Ihre Buchungen ansehen',
    yours: 'Ihre Restaurants', add: 'Restaurant hinzufügen', edit: 'Restaurant bearbeiten', noneYet: 'Sie haben noch kein Restaurant.',
    name: 'Name', where: 'Straße oder Viertel', opens: 'Öffnet', closes: 'Schließt', seats: 'Plätze gleichzeitig', price: 'Üblicher Preis pro Person, in US-Dollar',
    closed: 'Geschlossen am', family: 'Für Kinder geeignet', atTable: 'Tisch für {n}',
    offer: { title: 'Restaurant oder Café', about: 'Nehmen Sie Tischreservierungen an.' },
  },
  errors: { restaurant_hours: 'Schließen muss mindestens eine Stunde nach dem Öffnen liegen.', already_reserved: 'Sie haben dort für diese Zeit schon eine Tischanfrage.', restaurant_not_found: 'Dieses Restaurant wird nicht mehr angeboten.', no_table: 'Zu dieser Zeit ist kein Tisch frei.', closed_that_day: 'Das Restaurant ist an diesem Tag geschlossen.', not_at_that_time: 'Zu dieser Zeit gibt es keine Tische. Wählen Sie eine andere.' },
}
