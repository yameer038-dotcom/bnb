"""About 100 made-up places for testing, built from small hand-written pieces.

Every text is written in all four languages. The same seed always gives the same places.
Load them with `python -m app.load_demo_places`.
"""

import math
import random

from .data import AMENITIES

COASTAL_CITIES = {"latakia", "tartus"}

# Price range in USD per night and guest range, per type.
PRICES = {"house": (25, 70), "chalet": (35, 90), "farm": (45, 120), "sea": (30, 85)}
GUESTS = {"house": (2, 8), "chalet": (2, 8), "farm": (6, 12), "sea": (2, 8)}
# How often each type is picked.
TYPE_WEIGHTS = {"house": 30, "chalet": 25, "farm": 25, "sea": 20}

# Chance of each amenity, per type.
AMENITY_CHANCE = {
    "house": {"solar": 0.5, "wifi": 0.9, "hot_water": 0.95, "ac": 0.6, "parking": 0.2, "pool": 0.0},
    "chalet": {"solar": 0.6, "wifi": 0.7, "hot_water": 0.9, "ac": 0.25, "parking": 0.85, "pool": 0.15},
    "farm": {"solar": 0.7, "wifi": 0.6, "hot_water": 0.9, "ac": 0.6, "parking": 0.95, "pool": 0.75},
    "sea": {"solar": 0.4, "wifi": 0.9, "hot_water": 0.95, "ac": 0.9, "parking": 0.5, "pool": 0.1},
}


def _t(en, ar, fr, de):
    return {"en": en, "ar": ar, "fr": fr, "de": de}


def _area(types, where, note):
    return {"types": set(types), "where": _t(*where), "note": _t(*note)}


# Neighbourhoods and nearby areas per city, which types fit there, and one line about each.
AREAS = {
    "damascus": [
        _area(["house"], ("Old City, Damascus", "دمشق القديمة", "Vieille ville, Damas", "Altstadt, Damaskus"),
              ("A few minutes on foot from the Umayyad Mosque and Souq al-Hamidiyeh.", "على بعد دقائق سيراً من الجامع الأموي وسوق الحميدية.",
               "À quelques minutes à pied de la mosquée des Omeyyades et du souk Hamidiyé.", "Wenige Gehminuten von der Umayyaden-Moschee und dem Suq al-Hamidiyya entfernt.")),
        _area(["house"], ("Bab Touma, Damascus", "باب توما، دمشق", "Bab Touma, Damas", "Bab Touma, Damaskus"),
              ("Narrow lanes full of cafés and small restaurants.", "حارات ضيقة مليئة بالمقاهي والمطاعم الصغيرة.",
               "Des ruelles étroites pleines de cafés et de petits restaurants.", "Enge Gassen voller Cafés und kleiner Restaurants.")),
        _area(["house"], ("Mezzeh, Damascus", "المزة، دمشق", "Mezzé, Damas", "Mezzeh, Damaskus"),
              ("A calm residential area with shops and bakeries nearby.", "حي سكني هادئ قريب من المحلات والأفران.",
               "Un quartier résidentiel calme, avec commerces et boulangeries à proximité.", "Ein ruhiges Wohnviertel mit Läden und Bäckereien in der Nähe.")),
        _area(["chalet", "farm"], ("Bloudan, Damascus countryside", "بلودان، ريف دمشق", "Bloudan, campagne de Damas", "Bludan, Umland von Damaskus"),
              ("High in the mountains, and cool even in August.", "في أعالي الجبال، والجو منعش حتى في آب.",
               "Haut dans la montagne, il y fait frais même en août.", "Hoch in den Bergen, selbst im August angenehm kühl.")),
        _area(["chalet", "farm"], ("Zabadani, Damascus countryside", "الزبداني، ريف دمشق", "Zabadani, campagne de Damas", "Zabadani, Umland von Damaskus"),
              ("Orchards and springs in a green mountain valley.", "بساتين وينابيع في وادٍ جبلي أخضر.",
               "Des vergers et des sources dans une vallée de montagne verdoyante.", "Obstgärten und Quellen in einem grünen Bergtal.")),
    ],
    "aleppo": [
        _area(["house"], ("Old City, Aleppo", "حلب القديمة", "Vieille ville, Alep", "Altstadt, Aleppo"),
              ("Close to the Citadel and the covered souks.", "قريب من القلعة والأسواق المسقوفة.",
               "Près de la citadelle et des souks couverts.", "Nahe der Zitadelle und den überdachten Suqs.")),
        _area(["house"], ("Aziziyeh, Aleppo", "العزيزية، حلب", "Aziziyé, Alep", "Azizieh, Aleppo"),
              ("A lively district of old balconies, cafés and pastry shops.", "حي نابض بالحياة، فيه شرفات قديمة ومقاهٍ ومحلات حلويات.",
               "Un quartier animé aux vieux balcons, plein de cafés et de pâtisseries.", "Ein lebhaftes Viertel mit alten Balkonen, Cafés und Konditoreien.")),
        _area(["house"], ("Al-Jdeideh, Aleppo", "الجديدة، حلب", "Jdeidé, Alep", "al-Dschdaide, Aleppo"),
              ("Stone lanes lined with old merchant houses.", "أزقة حجرية تصطف على جانبيها بيوت التجار القديمة.",
               "Des ruelles pavées bordées d'anciennes demeures de marchands.", "Gepflasterte Gassen mit alten Kaufmannshäusern.")),
        _area(["farm"], ("Countryside, Aleppo", "ريف حلب", "Campagne d'Alep", "Umland von Aleppo"),
              ("Olive and pistachio groves as far as the eye can see.", "بساتين زيتون وفستق حلبي على مدّ النظر.",
               "Des oliveraies et des pistacheraies à perte de vue.", "Oliven- und Pistazienhaine, so weit das Auge reicht.")),
    ],
    "homs": [
        _area(["house"], ("Old City, Homs", "حمص القديمة", "Vieille ville, Homs", "Altstadt, Homs"),
              ("Black basalt houses near the old souk.", "بيوت من الحجر البازلتي الأسود قرب السوق القديم.",
               "Des maisons en basalte noir près du vieux souk.", "Häuser aus schwarzem Basalt nahe dem alten Suq.")),
        _area(["chalet", "farm"], ("Wadi al-Nasara, Homs", "وادي النصارى، حمص", "Wadi al-Nasara, Homs", "Wadi al-Nasara, Homs"),
              ("Green hills below the Krak des Chevaliers.", "تلال خضراء تحت قلعة الحصن.",
               "Des collines verdoyantes au pied du Krak des Chevaliers.", "Grüne Hügel unterhalb der Burg Krak des Chevaliers.")),
        _area(["chalet", "farm"], ("Lake Qattinah, Homs", "بحيرة قطينة، حمص", "Lac de Qattinah, Homs", "Qattina-See, Homs"),
              ("Close to the lake, with sunsets over the water.", "قرب البحيرة، حيث تغرب الشمس فوق الماء.",
               "Près du lac, avec des couchers de soleil sur l'eau.", "Nahe am See, mit Sonnenuntergängen über dem Wasser.")),
    ],
    "hama": [
        _area(["house"], ("Old City, Hama", "حماة القديمة", "Vieille ville, Hama", "Altstadt, Hama"),
              ("Old alleys a short walk from the river.", "أزقة قديمة على بعد خطوات من النهر.",
               "De vieilles ruelles à deux pas de la rivière.", "Alte Gassen, nur ein paar Schritte vom Fluss.")),
        _area(["house", "farm"], ("Orontes riverside, Hama", "ضفاف العاصي، حماة", "Bords de l'Oronte, Hama", "Am Orontes, Hama"),
              ("Within earshot of the creaking norias.", "على مسمع من أنين النواعير.",
               "On entend grincer les norias.", "In Hörweite der knarrenden Wasserräder.")),
        _area(["farm"], ("Countryside, Hama", "ريف حماة", "Campagne de Hama", "Umland von Hama"),
              ("Wheat fields and quiet village roads.", "حقول قمح وطرق قروية هادئة.",
               "Des champs de blé et de petites routes de village tranquilles.", "Weizenfelder und ruhige Dorfstraßen.")),
        _area(["chalet", "farm"], ("Masyaf, Hama countryside", "مصياف، ريف حماة", "Masyaf, campagne de Hama", "Masyaf, Umland von Hama"),
              ("Wooded hills below Masyaf castle.", "تلال مشجرة تحت قلعة مصياف.",
               "Des collines boisées au pied du château de Masyaf.", "Bewaldete Hügel unterhalb der Burg von Masyaf.")),
    ],
    "latakia": [
        _area(["sea"], ("Corniche, Latakia", "الكورنيش، اللاذقية", "Corniche, Lattaquié", "Corniche, Latakia"),
              ("The promenade and the beach are just across the road.", "الكورنيش والشاطئ على الجهة المقابلة من الطريق.",
               "La promenade et la plage sont juste de l'autre côté de la route.", "Promenade und Strand liegen direkt auf der anderen Straßenseite.")),
        _area(["sea"], ("Ras al-Bassit, Latakia", "رأس البسيط، اللاذقية", "Ras al-Bassit, Lattaquié", "Ras al-Bassit, Latakia"),
              ("A bay of dark sand under green hills.", "خليج برمل داكن تحت تلال خضراء.",
               "Une baie de sable sombre au pied de collines verdoyantes.", "Eine Bucht mit dunklem Sand unter grünen Hügeln.")),
        _area(["sea"], ("Jableh, Latakia", "جبلة، اللاذقية", "Jablé, Lattaquié", "Dschabla, Latakia"),
              ("A small fishing town with a Roman theatre.", "بلدة صيد صغيرة فيها مسرح روماني.",
               "Une petite ville de pêcheurs avec un théâtre romain.", "Ein kleiner Fischerort mit römischem Theater.")),
        _area(["chalet"], ("Slunfeh, Latakia", "صلنفة، اللاذقية", "Slunfeh, Lattaquié", "Slunfeh, Latakia"),
              ("Pine forests at more than 1,000 metres.", "غابات صنوبر على ارتفاع يزيد عن ألف متر.",
               "Des forêts de pins à plus de 1 000 mètres d'altitude.", "Kiefernwälder auf über 1.000 Metern Höhe.")),
        _area(["chalet", "farm"], ("Kasab, Latakia", "كسب، اللاذقية", "Kassab, Lattaquié", "Kassab, Latakia"),
              ("Apple orchards in the hills, half an hour from the beaches.", "بساتين تفاح في الجبال، على بعد نصف ساعة من الشواطئ.",
               "Des vergers de pommiers dans les collines, à une demi-heure des plages.", "Apfelgärten in den Hügeln, eine halbe Stunde von den Stränden.")),
    ],
    "tartus": [
        _area(["sea"], ("Corniche, Tartus", "الكورنيش، طرطوس", "Corniche, Tartous", "Corniche, Tartus"),
              ("Facing Arwad island, with fishing boats in the harbour.", "مقابل جزيرة أرواد، وقوارب الصيد في الميناء.",
               "Face à l'île d'Arwad, avec les bateaux de pêche au port.", "Gegenüber der Insel Arwad, mit Fischerbooten im Hafen.")),
        _area(["sea", "house"], ("Arwad Island, Tartus", "جزيرة أرواد، طرطوس", "Île d'Arwad, Tartous", "Insel Arwad, Tartus"),
              ("No cars, just boats, old walls and the sea all around.", "لا سيارات، بل قوارب وأسوار قديمة والبحر من كل جانب.",
               "Pas de voitures : des bateaux, de vieux remparts et la mer tout autour.", "Keine Autos, nur Boote, alte Mauern und ringsum das Meer.")),
        _area(["house", "chalet", "farm"], ("Safita, Tartus", "صافيتا، طرطوس", "Safita, Tartous", "Safita, Tartus"),
              ("A hillside town around its old white tower.", "بلدة على سفح التل حول برجها الأبيض القديم.",
               "Une ville à flanc de colline autour de sa vieille tour blanche.", "Ein Städtchen am Hang rund um seinen alten weißen Turm.")),
        _area(["chalet"], ("Mashta al-Helu, Tartus", "مشتى الحلو، طرطوس", "Machta al-Helou, Tartous", "Maschta al-Helu, Tartus"),
              ("A mountain resort known for its fresh summer air.", "مصيف جبلي معروف بهوائه العليل صيفاً.",
               "Une station de montagne réputée pour la fraîcheur de ses étés.", "Ein Bergkurort, bekannt für seine frische Sommerluft.")),
        _area(["farm"], ("Countryside, Tartus", "ريف طرطوس", "Campagne de Tartous", "Umland von Tartus"),
              ("Citrus groves between the mountains and the sea.", "بساتين حمضيات بين الجبل والبحر.",
               "Des vergers d'agrumes entre la montagne et la mer.", "Zitrushaine zwischen Bergen und Meer.")),
    ],
    "palmyra": [
        _area(["house"], ("Near the ruins, Palmyra", "قرب آثار تدمر", "Près des ruines, Palmyre", "Nahe den Ruinen, Palmyra"),
              ("The colonnades and the desert are a short walk away.", "الأعمدة الأثرية والصحراء على مسافة قصيرة سيراً.",
               "Les colonnades et le désert sont à quelques pas.", "Die Säulenstraßen und die Wüste sind nur einen kurzen Fußweg entfernt.")),
        _area(["farm"], ("Palm oasis, Palmyra", "واحة النخيل، تدمر", "Palmeraie, Palmyre", "Palmenoase, Palmyra"),
              ("Among date palms and olive trees watered by an old spring.", "بين أشجار النخيل والزيتون التي يرويها نبع قديم.",
               "Au milieu des palmiers et des oliviers, irrigués par une source ancienne.", "Zwischen Dattelpalmen und Olivenbäumen, die eine alte Quelle bewässert.")),
    ],
}

NAMES = {
    "house": [
        _t("Jasmine house", "بيت الياسمين", "Maison du jasmin", "Haus zum Jasmin"),
        _t("House with the fountain", "بيت البحرة", "Maison à la fontaine", "Haus mit Brunnen"),
        _t("Lemon tree house", "بيت الليمونة", "Maison du citronnier", "Haus am Zitronenbaum"),
        _t("House under the vine", "بيت العريشة", "Maison sous la treille", "Haus unter der Weinlaube"),
        _t("Old merchant's house", "بيت التاجر القديم", "Ancienne maison de marchand", "Altes Kaufmannshaus"),
        _t("Little stone house", "بيت حجري صغير", "Petite maison en pierre", "Kleines Steinhaus"),
        _t("House of arches", "بيت القناطر", "Maison aux arcades", "Haus der Bögen"),
        _t("House with a roof terrace", "بيت مع سطح مطل", "Maison avec toit-terrasse", "Haus mit Dachterrasse"),
        _t("Family house", "بيت العائلة", "Maison de famille", "Familienhaus"),
        _t("House with a painted ceiling", "بيت السقف المزخرف", "Maison au plafond peint", "Haus mit bemalter Decke"),
    ],
    "chalet": [
        _t("Pine chalet", "شاليه الصنوبر", "Chalet des pins", "Kiefernchalet"),
        _t("Wooden chalet with fireplace", "شاليه خشبي مع مدفأة", "Chalet en bois avec cheminée", "Holzchalet mit Kamin"),
        _t("Hilltop chalet", "شاليه على التلة", "Chalet sur la colline", "Chalet auf dem Hügel"),
        _t("Cedar chalet", "شاليه الأرز", "Chalet du cèdre", "Zedernchalet"),
        _t("Valley view chalet", "شاليه بإطلالة على الوادي", "Chalet avec vue sur la vallée", "Chalet mit Talblick"),
        _t("Cosy chalet", "شاليه دافئ", "Chalet douillet", "Gemütliches Chalet"),
        _t("Chalet by the spring", "شاليه النبع", "Chalet de la source", "Chalet an der Quelle"),
        _t("Sunset chalet", "شاليه الغروب", "Chalet du couchant", "Abendrot-Chalet"),
        _t("Stone and wood chalet", "شاليه من الحجر والخشب", "Chalet de pierre et de bois", "Chalet aus Stein und Holz"),
    ],
    "farm": [
        _t("Olive farm", "مزرعة الزيتون", "Ferme des oliviers", "Olivenhof"),
        _t("Orchard farm", "مزرعة البستان", "Ferme du verger", "Obsthof"),
        _t("Farm with a big garden", "مزرعة بحديقة واسعة", "Ferme avec grand jardin", "Bauernhof mit großem Garten"),
        _t("Fig tree farm", "مزرعة التين", "Ferme des figuiers", "Feigenhof"),
        _t("Vineyard farm", "مزرعة الكروم", "Ferme des vignes", "Hof am Weinberg"),
        _t("Old stone farmhouse", "بيت ريفي حجري قديم", "Vieille ferme en pierre", "Alter Steinhof"),
        _t("Farm by the spring", "مزرعة النبع", "Ferme de la source", "Hof an der Quelle"),
        _t("Pomegranate farm", "مزرعة الرمان", "Ferme des grenadiers", "Granatapfelhof"),
        _t("Walnut farm", "مزرعة الجوز", "Ferme des noyers", "Walnusshof"),
    ],
    "sea": [
        _t("Beach apartment", "شقة على الشاطئ", "Appartement en bord de plage", "Strandwohnung"),
        _t("Apartment with a sea balcony", "شقة بشرفة على البحر", "Appartement avec balcon sur la mer", "Wohnung mit Balkon zum Meer"),
        _t("Fisherman's house", "بيت الصياد", "Maison du pêcheur", "Fischerhaus"),
        _t("House with the blue door", "بيت الباب الأزرق", "Maison à la porte bleue", "Haus mit der blauen Tür"),
        _t("Sunset terrace apartment", "شقة بتراس على الغروب", "Appartement avec terrasse au couchant", "Wohnung mit Abendterrasse"),
        _t("Harbour view apartment", "شقة مطلة على الميناء", "Appartement avec vue sur le port", "Wohnung mit Hafenblick"),
        _t("Sea breeze apartment", "شقة نسيم البحر", "Appartement de la brise marine", "Wohnung in der Meeresbrise"),
    ],
}

DESCRIPTIONS = {
    "house": [
        _t("Rooms open onto a shaded courtyard with a small fountain.", "تنفتح الغرف على فناء مظلل فيه بحرة صغيرة.",
           "Les chambres donnent sur une cour ombragée avec une petite fontaine.", "Die Zimmer gehen auf einen schattigen Innenhof mit kleinem Brunnen."),
        _t("Restored with care, keeping the old wood and stone.", "رُمِّم بعناية مع الحفاظ على الخشب والحجر القديمين.",
           "Restaurée avec soin, en gardant le bois et la pierre d'origine.", "Liebevoll restauriert, mit dem alten Holz und Stein."),
        _t("High ceilings keep the rooms cool in summer.", "الأسقف العالية تُبقي الغرف باردة في الصيف.",
           "Les hauts plafonds gardent les pièces fraîches en été.", "Hohe Decken halten die Räume im Sommer kühl."),
        _t("Have breakfast on the roof as the city wakes up.", "تناول الفطور على السطح بينما تستيقظ المدينة.",
           "Prenez le petit-déjeuner sur le toit pendant que la ville s'éveille.", "Frühstücken Sie auf dem Dach, während die Stadt erwacht."),
        _t("A simple, clean home with a fully equipped kitchen.", "بيت بسيط ونظيف مع مطبخ مجهز بالكامل.",
           "Un logement simple et propre, avec une cuisine entièrement équipée.", "Ein schlichtes, sauberes Zuhause mit voll ausgestatteter Küche."),
        _t("The hosts live next door and are happy to help.", "أصحاب البيت يسكنون بالجوار ويسعدهم تقديم المساعدة.",
           "Les hôtes habitent à côté et vous aideront volontiers.", "Die Gastgeber wohnen nebenan und helfen gern."),
    ],
    "chalet": [
        _t("A wood stove for cool evenings and a balcony for the mornings.", "مدفأة حطب للأمسيات الباردة وشرفة لصباحات هادئة.",
           "Un poêle à bois pour les soirées fraîches et un balcon pour le matin.", "Ein Holzofen für kühle Abende und ein Balkon für den Morgen."),
        _t("Wide windows look out over the trees.", "نوافذ واسعة تطل على الأشجار.",
           "De grandes fenêtres donnent sur les arbres.", "Große Fenster blicken auf die Bäume."),
        _t("A garden with a barbecue and a table for long dinners.", "حديقة فيها شواية وطاولة للسهرات الطويلة.",
           "Un jardin avec barbecue et une table pour les longs dîners.", "Ein Garten mit Grill und einem Tisch für lange Abendessen."),
        _t("Quiet and away from traffic, with walking paths from the door.", "هادئ وبعيد عن الزحام، ومسارات المشي تبدأ من الباب.",
           "Au calme, loin de la circulation, avec des sentiers dès la porte.", "Ruhig, abseits vom Verkehr, mit Wanderwegen direkt vor der Tür."),
        _t("Built of wood and stone, warm in winter and cool in summer.", "مبني من الخشب والحجر، دافئ شتاءً ومنعش صيفاً.",
           "Construit en bois et en pierre, chaud l'hiver et frais l'été.", "Aus Holz und Stein gebaut, warm im Winter und kühl im Sommer."),
    ],
    "farm": [
        _t("Plenty of space for big families and gatherings.", "مساحة واسعة للعائلات الكبيرة والجَمعات.",
           "Beaucoup d'espace pour les grandes familles et les réunions.", "Viel Platz für große Familien und Treffen."),
        _t("Fresh eggs, vegetables and fruit from the farm in season.", "بيض وخضار وفواكه طازجة من المزرعة في موسمها.",
           "Œufs frais, légumes et fruits de la ferme selon la saison.", "Frische Eier, Gemüse und Obst vom Hof, je nach Saison."),
        _t("Shaded seating under the trees and a big outdoor grill.", "جلسات مظللة تحت الأشجار وشواية كبيرة في الهواء الطلق.",
           "Des coins ombragés sous les arbres et un grand barbecue en plein air.", "Schattige Sitzecken unter den Bäumen und ein großer Grill im Freien."),
        _t("Children can play safely on the lawn.", "يستطيع الأطفال اللعب بأمان على العشب.",
           "Les enfants peuvent jouer en toute sécurité sur la pelouse.", "Kinder können sicher auf dem Rasen spielen."),
        _t("A spacious farmhouse surrounded by fruit trees.", "بيت ريفي واسع تحيط به الأشجار المثمرة.",
           "Une ferme spacieuse entourée d'arbres fruitiers.", "Ein geräumiges Bauernhaus, umgeben von Obstbäumen."),
    ],
    "sea": [
        _t("Fall asleep to the sound of the waves.", "نوم هانئ على صوت الأمواج.",
           "Endormez-vous au bruit des vagues.", "Schlafen Sie beim Rauschen der Wellen ein."),
        _t("A balcony for morning coffee with a view of the sea.", "شرفة لقهوة الصباح مع إطلالة على البحر.",
           "Un balcon pour le café du matin, face à la mer.", "Ein Balkon für den Morgenkaffee mit Blick aufs Meer."),
        _t("Fresh fish restaurants are just around the corner.", "مطاعم السمك الطازج على بعد خطوات.",
           "Les restaurants de poisson frais sont juste à côté.", "Fischrestaurants mit fangfrischem Fisch gleich um die Ecke."),
        _t("Bright rooms, a sea breeze and the beach a few steps away.", "غرف مشرقة ونسيم البحر والشاطئ على بعد خطوات.",
           "Des pièces lumineuses, la brise marine et la plage à quelques pas.", "Helle Räume, eine Meeresbrise und der Strand nur wenige Schritte entfernt."),
        _t("Watch the sun set over the Mediterranean from the terrace.", "شاهد الشمس تغرب فوق المتوسط من التراس.",
           "Regardez le soleil se coucher sur la Méditerranée depuis la terrasse.", "Sehen Sie von der Terrasse aus die Sonne über dem Mittelmeer untergehen."),
    ],
}

LANGUAGES = ("en", "ar", "fr", "de")


def _join(*parts: dict) -> dict:
    return {lang: " ".join(part[lang] for part in parts) for lang in LANGUAGES}


def _bedrooms(rng: random.Random, guests: int) -> int:
    """About two guests per bedroom, sometimes one fewer room in bigger places."""
    rooms = math.ceil(guests / 2)
    if guests >= 4 and rng.random() < 0.3:
        rooms -= 1
    return max(1, rooms)


def _price(rng: random.Random, type: str, guests: int) -> int:
    """Higher for more guests, with some noise, always inside the type's range."""
    low, high = PRICES[type]
    g_low, g_high = GUESTS[type]
    share = (guests - g_low) / (g_high - g_low)
    price = low + share * (high - low) + rng.randint(-8, 8)
    return int(min(high, max(low, round(price))))


def _amenities(rng: random.Random, type: str) -> list[str]:
    chance = AMENITY_CHANCE[type]
    return [a for a in AMENITIES if rng.random() < chance[a]]


# Hours of grid electricity a day, per city: cities differ a lot.
POWER_HOURS = {
    "damascus": (4, 6, 8, 10, 12, 24), "aleppo": (2, 4, 6, 8, 10), "homs": (4, 6, 8, 10),
    "hama": (4, 6, 8, 10), "latakia": (6, 8, 10, 12, 24), "tartus": (6, 8, 10, 12, 24), "palmyra": (0, 2, 4),
}
GENERATOR_CHANCE = {"house": 0.2, "chalet": 0.35, "farm": 0.55, "sea": 0.25}
# How heating is done, per type, as (kind, weight).
HEATING_KINDS = {
    "house": (("diesel", 4), ("gas", 3), ("electric", 2)),
    "chalet": (("wood", 5), ("diesel", 3), ("gas", 1)),
    "farm": (("wood", 4), ("diesel", 4), ("gas", 1)),
    "sea": (("electric", 4), ("none", 3), ("gas", 1)),
}
FAMILIES_ONLY_CHANCE = {"house": 0.0, "chalet": 0.3, "farm": 0.45, "sea": 0.0}


def _power_and_water(rng: random.Random, place: dict) -> dict:
    """Power, water, heating and families-only for one demo place."""
    type, solar = place["type"], "solar" in place["amenities"]
    hours = rng.choice(POWER_HOURS[place["city"]])
    # Solar is often paired with a generator for cloudy days.
    generator = rng.random() < (GENERATOR_CHANCE[type] + (0.2 if solar else 0))
    kinds, weights = zip(*HEATING_KINDS[type])
    return {
        "power_hours": hours,
        "generator": generator,
        "water_tank": type == "farm" or rng.random() < 0.85,
        "heating": rng.choices(kinds, weights=weights)[0],
        "families_only": rng.random() < FAMILIES_ONLY_CHANCE[type],
    }


def make_demo_places(count: int = 100, seed: int = 7) -> list[dict]:
    """Place fields (without position) for `count` demo places, ids demo-001, demo-002, ..."""
    rng = random.Random(seed)
    types = list(TYPE_WEIGHTS)
    # Every (city, area) where each type fits.
    spots = {t: [(city, area) for city, areas in AREAS.items() for area in areas if t in area["types"]] for t in types}
    used = set()
    places = []
    for n in range(1, count + 1):
        type = rng.choices(types, weights=[TYPE_WEIGHTS[t] for t in types])[0]
        # Avoid the same name in the same area while there are other choices.
        for _ in range(20):
            city, area = rng.choice(spots[type])
            name_index = rng.randrange(len(NAMES[type]))
            key = (type, name_index, area["where"]["en"])
            if key not in used:
                break
        used.add(key)
        guests = rng.randint(*GUESTS[type])
        places.append({
            "id": f"demo-{n:03d}",
            "type": type,
            "city": city,
            "price": _price(rng, type, guests),
            "max_guests": guests,
            "bedrooms": _bedrooms(rng, guests),
            "name": dict(NAMES[type][name_index]),
            "where": dict(area["where"]),
            "about": _join(rng.choice(DESCRIPTIONS[type]), area["note"]),
            "amenities": _amenities(rng, type),
            "photos": [],
            "status": "live",
            "owner_id": None,
        })
    # A separate random stream, so the fields above stay the same as before.
    details = random.Random(f"{seed}-power-and-water")
    for place in places:
        place.update(_power_and_water(details, place))
    # Day use: farms with a pool, and some chalets, can be booked for a family day.
    day = random.Random(f"{seed}-day-use")
    for place in places:
        offers = ("pool" in place["amenities"] and place["type"] == "farm") or (place["type"] == "chalet" and day.random() < 0.3)
        if offers:
            place.update(day_use_price=max(15, round(place["price"] * 0.6 / 5) * 5), day_start="10:00", day_end="20:00")
    return places
