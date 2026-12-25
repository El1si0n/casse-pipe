/**
 * Rôle : Branches de factions (échelle de titres, noms, caractères possibles d'une tribu), dans l'esprit « Poudre et voiles » (1450 à 1650). Le nom, tiré une fois, ne change jamais ; le titre qui le précède suit la taille du pays.
 * Exports : NATION_BRANCHES, TRIBE_BRANCHES.
 * Dépendances : aucune (échelles dans titles.js, choix de la branche dans milieus.js). Table de données : article en tête (« la », « les »…) quand le nom en porte un.
 */

export const NATION_BRANCHES = {
  // Royaumes et duchés des plaines
  feodal: { ladder: 'feodal', names: [
    'Valmorne', 'Clairbois', 'Rocheval', 'Aubemont', 'Bellecourt', 'Fortbois', 'Cerfmont', 'Tourlande', 'Pierrefont', 'Chêneval', 'Frêneval',
    'Noyermont', 'Vertbois', 'Grisbourg', 'Blancval', 'Noirmont', 'Rougeclos', 'Doréval', 'Cristalval', 'Épineval', 'Castelmar', 'Sérignac',
    'Brévonne', 'Rive-Haute', 'Belvaux', 'Fontclair', 'Véranne', 'Rochetour', 'Sablefort', 'Alverne', 'Vaux-le-Lac', 'Montfaucré', 'Aubremer',
    'Orvanne', 'Haute-Lisse', 'Tourvielle', 'Gravenoise',
  ] },
  // Couronnes de la péninsule
  peninsule: { ladder: 'feodal', names: [
    'Almarilla', 'Torrealba', 'Villanera', 'Castrovera', 'Monteluz', 'Salvatierra', 'Peñaroja', 'Riosanto', 'Belmarosa', 'Aldaría', 'Navarosa',
    'Santarosa', 'Lusamar', 'Vilamor', 'Douramar', 'Campoverde', 'Serranova', 'Algavira', 'Montesol', 'Estrelada',
  ] },
  // Îles et landes de l’océan
  landes: { ladder: 'feodal', names: [
    'Ashmere', 'Kingsmoor', 'Dunhallow', 'Wexmoor', 'Thornwick', 'Blackmere', 'Glenmorra', 'Strathmoor', 'Carrowmere', 'Kildrennan', 'Penhallow',
    'Aberwen', 'Llanmoor', 'Tregarth', 'Ravensmoor', 'Inverloch', 'Dunmorra', 'Stormhold',
  ] },
  // Couronnes du nord
  nordique: { ladder: 'feodal', names: [
    'Nordholm', 'Grimstad', 'Korsholm', 'Skjoldmark', 'Vinterborg', 'Hallmark', 'Ulvdal', 'Frosthavn', 'Jarnsund', 'Tornvik', 'Ravnmark', 'Eldarvik',
    'Strandholm', 'Isbergen', 'Haldoria', 'Kelmarna', 'Savolinna', 'Tuorela', 'Varjaland', 'Lohjamaa',
  ] },
  // Terres de frontière
  marche: { ladder: 'marche', names: [
    'Marcheval', 'Frontbois', 'Ostmarch', 'Valfront', 'Clairmarche', 'Rochemarche', 'Belmarch', 'Fortval', 'Hautmarch', 'Grisfront', 'Osterland',
    'Lindenmark', 'Dornbach', 'Falkenried', 'Weissenmark', 'Hohenwald', 'Grauland', 'Sternau', 'Eichenmark', 'Kronberg', 'Altenmoor', 'Wolfsmark',
    'Brandau', 'Zandermark', 'Kaltensee', 'Eastmarch',
  ] },
  // Villes libres des fleuves
  cite: { ladder: 'cite', names: [
    'Marbrise', 'Corvelle', 'Ondemont', 'Rivamer', 'Salteval', 'Brumecôte', 'Havrene', 'Morgade', 'Flotval', 'Aubepont', 'Clairport', 'Lysbourg',
    'Rabenstadt', 'Vesterhaag', 'Oudewaal', 'Grevendam', 'Merwijk', 'Fairhaven',
  ] },
  // Républiques des côtes
  republique: { ladder: 'republique', names: [
    'Seravie', 'Mirelune', 'Ostval', 'Veylande', 'Solmire', 'Belaria', 'Nervane', 'Talmyre', 'Caelbourg', 'Auremont', 'Clairval', 'Belle-Rive',
    'Haute-Combe', 'Trois-Ponts', 'Val-Fleuri', 'Rive-Basse', 'Port-Clair', 'Aubeville', 'Ferbourg', 'Lysval', 'Ombrelune', 'Montefosca', 'Rocalba',
    'Valdoria', 'Portavento', 'Serravalle', 'Lagomare', 'Belcastro', 'Altamonte', 'Fiorenzana', 'Torremare', 'Calavria', 'Vescona', 'Marantino',
    'Ombrosa', 'Santelmo', 'Aquilona', 'Terranera', 'Pietradoro', 'Castelvento', 'Morosina',
  ] },
  // Ligues marchandes
  ligue: { ladder: 'ligue', names: [
    'le Pont Ancien', 'les Trois Ports', 'la Baie Claire', 'le Port Ancien', 'la Mer Froide', 'la Falaise Blanche', 'le Vieux Pont', 'les Deux Rives',
    'la Côte Grise', 'la Route d’Argent', 'la Porte de Fer', 'la Longue Rive', 'la Côte des Tempêtes', 'les Collines Pâles', 'le Dernier Havre',
  ] },
  // Contrebandiers
  contrebande: { ladder: 'contrebande', names: [
    'Corvemarché', 'Loup-Port', 'Brumebourg', 'Malcour', 'Ferfoire', 'Ombreval', 'Sauveport', 'Vieux-Marché',
  ] },
  // Vallées libres des montagnes
  montagnard: { ladder: 'montagnard', names: [
    'Grysmont', 'Aigleval', 'Combeval', 'Ifmorne', 'Rocheclaire', 'Brumepierre', 'Corbeauval', 'Saulerive', 'Hauteur', 'Basmorne',
  ] },
  // Seigneuries des collines
  collines: { ladder: 'collines', names: [
    'Cimval', 'Rocourt', 'Hautmont', 'Pierrecour', 'Valcime', 'Gryscourt', 'Aiglemont', 'Combefort', 'Ifcour', 'la Chapelle Basse',
    'le Monastère Blanc',
  ] },
  // Ordres militaires
  ordre: { ladder: 'ordre', names: [
    'le Fer Blanc', 'le Lys d’Argent', 'les Trois Épées', 'la Tour Blanche', 'le Bouclier Brisé', 'la Lame Sainte', 'le Serment de Fer',
    'la Bannière Noire', 'le Casque d’Or', 'la Couronne Brisée', 'la Flamme Pâle', 'la Dernière Veille', 'la Marche Grise',
  ] },
  // Voïvodies de l’est
  voivodie: { ladder: 'voivodie', names: [
    'Solvénie', 'Volgorad', 'Karpovie', 'Zagorovie', 'Belogora', 'Radomirie', 'Krasnovie', 'Velimirie', 'Dobravie', 'Morovar', 'Tcherniva',
    'Stanoslavie', 'Zemgorod', 'Polanovie', 'Ruskova', 'Drakovar', 'Lubomirie', 'Szekelvar', 'Kérovar', 'Ostrograd',
  ] },
  // Émirats et cités du désert
  emirat: { ladder: 'emirat', names: [
    'Qasr-Amar', 'Al-Zahira', 'Dar-Salim', 'Tazmira', 'Azaghane', 'Ouarzamir', 'Sidi-Marar', 'Nadjira', 'Al-Mansar', 'Qamarane', 'Hadramar',
    'Zafirane', 'Bahr-Nour', 'Safiyane', 'Marsa-Kebira', 'Djebel-Nour', 'Wadirane', 'Tamazgane', 'Al-Rimal', 'Yamarane',
  ] },
  // Beylicats et khanats de la steppe
  khanat: { ladder: 'khanat', names: [
    'Karadoran', 'Altinova', 'Yildizar', 'Demirkhan', 'Sarayova', 'Kizilova', 'Bozkirie', 'Tashkhanie', 'Khorazan', 'Mirabad', 'Zarafshane',
    'Firuzane', 'Gulzaman', 'Shahrazan', 'Ardavane', 'Turanshah', 'Sevindjan', 'Kalmistan', 'Orzhanie', 'Bahramabad',
  ] },
  // Royaumes de l’or et des grands fleuves
  or: { ladder: 'or', names: [
    'Songharé', 'Mandoubara', 'Wagadara', 'Kanémara', 'Zanfaru', 'Osantara', 'Dahalou', 'Oyorane', 'Béninka', 'Kombolo', 'Loangara', 'Ndoumbala',
    'Monomara', 'Zimbaré', 'Kilwambé', 'Mombarane', 'Aksoulem', 'Gondarie', 'Merowane', 'Timbalka',
  ] },
  // Royaumes d’épices et de mousson
  mousson: { ladder: 'mousson', names: [
    'Rajavane', 'Vijayanar', 'Chandrapali', 'Malabarane', 'Suryagarh', 'Devanagar', 'Kalindara', 'Mahendrapali', 'Indrapali', 'Ratnagarh',
    'Golkandar', 'Jayamandir', 'Kondavar', 'Simhagarh', 'Nilapour', 'Samudrapour', 'Vasantara', 'Ashokane', 'Padmanagar', 'Vikramgarh',
  ] },
  // Royaumes de la jungle et des détroits
  detroits: { ladder: 'detroits', names: [
    'Ayuravane', 'Suvarnapali', 'Lanxane', 'Champavane', 'Angkorane', 'Dai-Phuong', 'Phra-Suryan', 'Srivayane', 'Majarupa', 'Selarang', 'Tanjungar',
    'Makalane', 'Kotaraja', 'Bandamar', 'Raya-Lumut', 'Sulawar', 'Mandalaya', 'Pegunane', 'Taungwara', 'Hanthavane',
  ] },
  // Empires et confédérations du ponant
  ponant: { ladder: 'ponant', names: [
    'Tenocalco', 'Tlaxcora', 'Texcolan', 'Xochimar', 'Mayalpan', 'Chichenal', 'Tikalan', 'Cuzcaya', 'Tawanqori', 'Quitolan', 'Chanquilla', 'Tiwanara',
    'Muiscaya', 'Bacatane', 'Arawana', 'Cahomani', 'Onontara', 'Wabanéki', 'Algomera', 'Missawane',
  ] },
  // Provinces du levant
  levant: { ladder: 'levant', names: [
    'Tianshan-Fu', 'Longhai', 'Jinzhou-Lo', 'Baishan', 'Hailong', 'Yunzhao', 'Xianyue', 'Donghe', 'Haneul', 'Seorang', 'Baekhan', 'Choryang',
    'Hwangsan',
  ] },
  // Shogunats du levant
  nippon: { ladder: 'shogunal', names: [
    'Kuromatsu', 'Shirakawa-No', 'Akitsuma', 'Tsukimori', 'Hoshigawa', 'Takamine', 'Minakuni',
  ] },
  // Grandes maisons
  dynastie: { ladder: 'dynastie', names: [
    'Ferlande', 'Loupclair', 'Boisclair', 'Rivelande', 'Ormeval', 'Roseauval', 'Genêtval', 'Morneclair', 'Valdorie', 'Aurevane',
  ] },
  // Terres d’Église
  religieux: { ladder: 'religieux', names: [
    'la Roche Grise', 'la Lumière', 'la Croix Noire', 'la Vierge de Fer', 'Saint-Aldric', 'Saint-Orlan', 'Sainte-Brune', 'la Colombe', 'le Lys Blanc',
    'la Couronne d’Épines', 'le Calice d’Or', 'la Flamme Sainte', 'le Livre de Pierre', 'la Porte du Ciel', 'les Trois Cloches', 'le Puits Sacré',
    'la Voix du Vent', 'les Cendres Saintes',
  ] },
  // Compagnies de mercenaires
  mercenaires: { ladder: 'mercenaires', names: [
    'le Fer Noir', 'la Lance Rouge', 'l’Acier Blanc', 'l’Épée Louée', 'le Corbeau d’Argent', 'le Loup de Guerre', 'la Main de Fer', 'le Casque Noir',
    'la Flèche Rouge', 'la Hache Sanglante', 'la Griffe d’Acier', 'le Soleil Noir', 'la Lune Rouge', 'la Tour de Guet', 'le Pont de Fer',
    'la Cendre Froide', 'le Vent Noir', 'la Roche Sanglante', 'l’Éperon d’Or', 'le Croc de Fer', 'la Lame Sourde', 'la Cuirasse Blanche',
    'le Marteau Rouge',
  ] },
};

// tempers : caractères possibles d'une tribu de la branche (TRIBE_TEMPERS de factions.js) ; répété, un caractère est tiré plus souvent
export const TRIBE_BRANCHES = {
  // Steppes et hauts plateaux
  steppes: { ladder: 'tribal', tempers: ['nomad', 'nomad', 'steady'], names: [
    'Karagaï', 'Ouldar', 'Sagaïr', 'Khaldoun-Or', 'Naïzak', 'Tarbagh', 'Ulaghan', 'Kouryen', 'Chagour', 'Dzoural', 'Kiptouk', 'Onggour', 'Torgaï',
    'Bargoun', 'Soukhaï', 'Tuvshin-Or', 'Aïmagh', 'Sarigh', 'Djebugaï', 'Ouzdeken', 'Bolortaï', 'Kökbaï',
  ] },
  // Hordes
  horde: { ladder: 'horde', tempers: ['nomad', 'nomad', 'steady'], names: [
    'Kaldrav', 'Thornkhar', 'Ostrag', 'Drakval', 'Fenkhar', 'Zelrag', 'Korvath', 'Iskrag', 'Vorgval', 'Urkhal', 'Temuk', 'Boroktaï', 'Tolgouth',
    'Ordouk', 'Bourghut', 'Altaghan', 'Yesuk', 'Batourk', 'Tengouz', 'Eltemish', 'Qoraltaï', 'Ögötaï', 'Arslouk', 'Tumenggi', 'Kumandaï', 'Jourgan',
    'Mergaï', 'Kerouk', 'Zargouth', 'Bayantaï',
  ] },
  // Toundra et forêts froides
  toundra: { ladder: 'tribal', tempers: ['nomad', 'nomad', 'steady'], names: [
    'Nenukta', 'Sivalik', 'Inuvak', 'Tchouvenn', 'Koragin', 'Evelkin', 'Saamuk', 'Yakourim', 'Ostelga', 'Volgounn', 'Kamcheva', 'Aliounik',
    'Selkouri', 'Nivelokh', 'Permelk', 'Lappelka', 'Kvennu', 'Suovara', 'Karjuna', 'Vepsilo', 'Zyrnak', 'Oukvalik', 'Tuktuvak', 'Naskaluk', 'Anuriq',
    'Ulkhanek', 'Tikhiri', 'Sednaq', 'Qalupik', 'Nanurak', 'Oumiavik', 'Tulukaq', 'Siqiniq', 'Pukkamo', 'Hiidenko', 'Otsovar', 'Kalmatsu',
    'Taïgouran', 'Hallakorpi', 'Ismerok', 'Joutsela', 'Mourmelk',
  ] },
  // Désert et oasis
  oasis: { ladder: 'tribal', tempers: ['nomad', 'steady', 'settled'], names: [
    'Zenagoum', 'Tamachel', 'les Ouled-Rih', 'les Beni-Zar', 'les Aït-Oumel', 'les Beni-Sakr', 'les Ouled-Nahr', 'les Aït-Yazil', 'Haratoun',
    'les Kel-Azrou', 'les Kel-Tamat', 'les Beni-Harr', 'Ghourab', 'Rouwaïk', 'Shamroukh', 'Zaghrit', 'Toubaren', 'Imzad', 'les Kel-Ounan',
    'les Aït-Sefroun', 'les Ouled-Dib', 'les Beni-Raml', 'Tidikel', 'Azgherou', 'Siwanit', 'Garamouz', 'Massouf', 'Nefzoul', 'Kabraoui', 'Mzaroun',
    'les Beni-Ghazal', 'les Aït-Tafat', 'les Ouled-Sahm', 'les Kel-Essouf', 'Tazrouk', 'les Beni-Jammal', 'Idjeraz', 'les Ouled-Najm',
  ] },
  // Savanes et forêts chaudes
  savanes: { ladder: 'tribal', tempers: ['nomad', 'steady', 'steady', 'settled'], names: [
    'Dagoumbé', 'Mossiba', 'Bambélou', 'Senékoro', 'Massounga', 'Tourkélo', 'Sambélé', 'Zoulindé', 'Kholumba', 'Ndebwa', 'Lobiré', 'Tiwoko', 'Nupélé',
    'Fanguélou', 'Tekoumba', 'Kalonga', 'Mbundélé', 'Ovankissa', 'Hiroumba', 'Makwélé', 'Nyamwira', 'Soukalimba', 'Dinkoro', 'Nouambé', 'Shiloumé',
    'Azandjo', 'Oromazi', 'Danakélé', 'Sereïko', 'Kroubala', 'Wolambé', 'Kiboundo', 'Djoumari', 'Tchokélo', 'Bawoundé', 'Yacoumbé', 'Gbandoro',
    'Ouroumé', 'Lingombé', 'Zambouko', 'Koumbalé', 'Mandoulo', 'Jabari-So', 'Obankolé',
  ] },
  // Montagnes et vallées d’altitude
  cimes: { ladder: 'tribal', tempers: ['steady', 'steady', 'settled'], names: [
    'Lezgoul', 'Tchervadi', 'Avaruk', 'Oskhari', 'Svanoul', 'Khevzar', 'Pashkoum', 'Kalarash', 'Baltorok', 'Hourzaï', 'Gouroungsé', 'Tamdzong',
    'Sherdawa', 'Lepkhang', 'Bhotkhang', 'Khamdzé', 'Golokpé', 'Naxiwé', 'Yikong', 'Miaolang', 'Lisourou', 'Akhoun', 'Kareddin', 'Shanlu',
    'Nagaroung', 'Mizoung', 'Santhoum', 'Gondelo', 'Bhilaou', 'Todarou', 'Drokyang', 'Tsangpé', 'Zanskou', 'Chitraloun', 'Ladoumé', 'Dolpowa',
    'Khyimgar', 'Rongdzé', 'Tashigoum', 'Dzongri', 'Kharkoum', 'Nyimalé',
  ] },
  // Îles et lagons
  lagons: { ladder: 'tribal', tempers: ['steady', 'steady', 'settled'], names: [
    'Tangarua', 'Moanaki', 'Rarotéa', 'Tahu-Nui', 'Motu-Hina', 'Hokulani', 'Aoterua', 'Fenua-Loa', 'Vavaïno', 'Niuloa', 'Kirimaki', 'Palauro',
    'Yapaluk', 'Chamolua', 'Dayaluk', 'Ibaloï', 'Torakaya', 'Bugalo', 'Asmaruk', 'Danirua', 'Igoramba', 'Ilugalo', 'Morokani', 'Visalaya', 'Batakoro',
    'Niasuwa', 'Mentalé', 'Aïnomori', 'Ryukemi', 'Emishiro', 'Kaïmanalo', 'Ulu-Moana', 'Pahuanu', 'Oroféna', 'Manu-Tea', 'Lagimoa', 'Wakahiva',
    'Hinaroa', 'Tiki-Roa', 'Vaïmaku', 'Lontaru', 'Pulau-Api',
  ] },
  // Plaines et forêts du ponant
  prairies: { ladder: 'tribal', tempers: ['nomad', 'steady'], names: [
    'Tahkoda', 'Lakonwi', 'Ogawissa', 'Chenawee', 'Arawapi', 'Kiwanee', 'Komawah', 'Apawichi', 'Navakonee', 'Hopitan', 'Zunakah', 'Mohawesi',
    'Shonewa', 'Païwuta', 'Mantahoka', 'Hawidah', 'Tlinakoï', 'Salwanee', 'Chinakwa', 'Kriwahé', 'Ojikwa', 'Hurontay', 'Mokawihe', 'Semawino',
    'Choktalee', 'Nachiwa', 'Tuskawee', 'Osagimi', 'Pawishna', 'Mandawika', 'Wapekona', 'Minotchee', 'Tahanka', 'Wichapi', 'Onawissa', 'Ketchiwa',
    'Sikomak', 'Nahimana', 'Wenonka', 'Istachee', 'Chaskawin', 'Mahkasan',
  ] },
  // Selves, cordillères et pampas
  selves: { ladder: 'tribal', tempers: ['steady', 'steady', 'settled'], names: [
    'Tupinaré', 'Guaraïmé', 'Chavantimo', 'Yanoméri', 'Tikunapo', 'Shuarimé', 'Jivaruna', 'Borouré', 'Karajuri', 'Kayapiti', 'Malpuché', 'Tehuanko',
    'Puelcura', 'Onashaga', 'Yahgalum', 'Aymaluri', 'Urokilla', 'Chankapi', 'Mochalco', 'Taïruma', 'Karibuna', 'Tainokwa', 'Lokumati', 'Wararoé',
    'Otomixtli', 'Zapolán', 'Mixtoco', 'Puréchalé', 'Huitzoc', 'Yaquimé', 'Quechoral', 'Ocelotzin', 'Itzamatul', 'Ayahuari', 'Paranaïma', 'Xinguru',
    'Caripuro', 'Tzompan', 'Iguarimé', 'Anahuasi', 'Sachayoc', 'Curimba',
  ] },
  // Landes et vieilles forêts
  bocages: { ladder: 'tribal', tempers: ['nomad', 'steady', 'steady', 'settled'], names: [
    'Kaldrune', 'Thornval', 'Ostmire', 'Urgal', 'Drakmorne', 'Fenval', 'Zelbrune', 'Korvane', 'Isklande', 'Vorgath', 'Rocmorne', 'Hautval', 'Cimalde',
    'Pierrenoire', 'Valbrune', 'Bran-Dour', 'Kerloar', 'Tregor-Du', 'Morvarc', 'Penn-Braz', 'Dunvel', 'Skarrag', 'Haldrung', 'Ulfgar', 'Thorgrim',
    'Bjarnak', 'Hrafnir', 'Gunnvald', 'Vendrik', 'Obodryn', 'Soravik', 'Kachoumba', 'Drevlok', 'Krivorok', 'Zaporok', 'Haïdemak', 'Morlagan',
    'Uskelj', 'Baskarri', 'Etxegor', 'Gwenvred', 'Karn-Ruz', 'Tormund', 'Zagrevik', 'Volkhov-Ra',
  ] },
  // Clans
  clans: { ladder: 'clans', tempers: ['steady', 'steady', 'settled'], names: [
    'Mac-Dorran', 'Mac-Brennoch', 'O-Kerrigar', 'O-Dalaigh', 'Mac-Tarvish', 'Mac-Ruadan', 'O-Fearghal', 'Mac-Fallon', 'les Cimes Blanches',
    'le Mont Clair', 'le Col Perdu', 'les Aiguilles', 'le Pic Blanc', 'la Crête Rouge', 'les Monts Jumeaux', 'la Falaise Basse', 'le Glacier Noir',
    'la Corne-Noire', 'le Loup-Gris', 'la Barbe-Rousse', 'la Dent-de-Fer', 'l’Œil-Blanc', 'le Crâne-Fendu', 'la Griffe-d’Ours', 'l’Aile-de-Freux',
    'le Pied-Léger', 'la Longue-Pique', 'la Vieille-Hache', 'la Noire-Mèche', 'le Sang-de-Cerf', 'la Peau-d’Élan', 'la Patte-de-Lynx',
    'l’Hermine-Grise', 'le Bec-de-Faucon', 'la Tête-de-Bois', 'le Cœur-de-Roche', 'les Fils-du-Vent', 'les Fils-d’Orage', 'les Filles-du-Sable',
    'les Nés-du-Givre', 'les Sept-Feux', 'les Neuf-Tentes', 'la Haute-Fumée', 'la Ronce-Noire', 'la Vipère-d’Or', 'le Sanglier-Noir',
    'le Cheval-Pâle', 'l’Aigle-Borgne', 'l’Ours-Dormant', 'le Cerf-Blanc', 'le Jaguar-Gris', 'le Bison-Rouge', 'le Chacal-Roux', 'le Héron-Noir',
    'le Tigre-Maigre', 'la Lune-Rousse', 'l’Étoile-Morte', 'le Miel-Sauvage', 'la Racine-Rouge', 'l’Écorce-Grise', 'la Mousse-Noire',
    'la Fougère-d’Or', 'le Grand-Tambour', 'le Tambour-Fendu', 'le Cor-Brisé', 'le Masque-d’Os', 'le Masque-Peint', 'la Plume-Rouge',
    'la Plume-d’Aigle', 'le Collier-d’Os', 'le Bras-Tatoué', 'le Front-Peint', 'la Natte-Longue', 'le Dernier-Feu', 'le Premier-Givre',
    'le Garde-Feu', 'les Perce-Brume',
  ] },
  // Peuples des terres
  peuples: { ladder: 'peuples', tempers: ['steady', 'steady', 'settled'], names: [
    'la Haute Lande', 'la Basse Rivière', 'les Trois Vallées', 'la Grande Forêt', 'les Plaines du Nord', 'la Côte Brumeuse', 'les Marais Salants',
    'la Combe Noire', 'les Hautes-Tours', 'le Val Profond', 'les Sources Vives', 'les Champs Dorés', 'la Rive Perdue', 'le Bois Sacré',
    'les Monts Blancs', 'la Lande Rouge', 'les Portes de Fer', 'le Fleuve Lent', 'la Mer Intérieure', 'les Trois Rivières', 'la Rive Basse',
    'les Vents Contraires', 'la Forêt Basse', 'les Ormes', 'les Chênes Verts', 'la Combe Sombre', 'le Val Silencieux', 'le Saule Pleureur',
    'les Frênes Argentés', 'la Lande Froide', 'le Bois Clair', 'le Gué Ancien', 'la Rivière Jumelle', 'l’Eau Claire', 'le Courant Noir',
    'la Rive Blanche', 'le Bras Mort', 'la Fontaine Basse',
  ] },
  // Bandes de brigands
  brigands: { ladder: 'brigands', tempers: ['nomad', 'steady', 'settled'], names: [
    'le Corbeau', 'la Pie', 'la Lame', 'le Borgne', 'le Boiteux', 'la Vipère', 'le Rat', 'le Faucon Noir', 'la Brume', 'le Cerf Rouge', 'le Chacal',
    'la Fouine', 'le Serpent', 'le Chien Noir', 'la Taupe', 'le Renard', 'le Porc-Épic', 'le Sanglier', 'le Hibou', 'la Mante', 'le Scorpion',
    'le Bouc', 'la Hyène', 'le Vautour', 'la Couleuvre', 'le Spectre', 'la Grimace', 'le Balafré', 'le Silencieux', 'la Forêt', 'la Route',
    'la Lande', 'la Combe', 'le Gué', 'la Roche', 'le Bois Noir', 'la Vieille Tour', 'le Pont Cassé', 'la Frontière', 'les Marais', 'la Côte',
    'le Col', 'la Mine', 'le Village Brûlé', 'la Chapelle', 'les Trois Chemins', 'la Rivière Basse', 'le Bois des Pendus', 'la Pierre Levée',
    'l’Eau Trouble', 'les Roseaux Noirs', 'la Tourbière Rouge', 'la Brume Basse', 'les Trois Étangs', 'la Vase Claire', 'le Gué Perdu',
    'les Herbes Hautes', 'la Main-Rouge', 'les Brise-Lance', 'les Tranche-Vent', 'les Brûle-Lande', 'les Croque-Loup', 'les Casse-Heaume',
    'les Fend-la-Bise', 'les Mange-Terre', 'les Boit-la-Pluie', 'les Sans-Bannière', 'les Sans-Seigneur', 'les Sans-Repos', 'les Marche-la-Nuit',
    'les Chante-Guerre', 'la Lame-Courbe', 'la Dague-Rouillée', 'le Mousquet-Noir', 'les Coupe-Gorge', 'les Saute-Ravin', 'les Dort-Debout',
    'les Rit-du-Diable', 'les Gratte-Tombe', 'les Passe-Muraille', 'les Tord-Fer', 'les Mord-la-Neige', 'les Os-Blanchis',
  ] },
  // Terres de brigands
  repaires: { ladder: 'repaires', tempers: ['steady', 'steady', 'settled'], names: [
    'Corvemal', 'Loupval', 'Brumecave', 'Ronceval', 'Piecourt', 'Malpassé', 'Fer-Rive', 'Ombreloup', 'Sauveterre', 'Vieux-Pont', 'Cendrelune',
    'Rougecombe', 'Noirbois', 'Griseval', 'Tourcassée',
  ] },
  // Flottes pirates
  pirates: { ladder: 'pirates', tempers: ['nomad', 'steady', 'settled'], names: [
    'le Corbeau Noir', 'le Cap Noir', 'les Dunes Grises', 'le Golfe Perdu', 'les Îles Jumelles', 'la Côte Sauvage', 'les Trois Îles',
    'les Voiles Rouges', 'la Marée de Fer', 'les Loups de Mer', 'la Voile-Déchirée', 'l’Ancre-Brisée', 'le Requin-Pâle', 'le Sel-Amer',
    'le Vent-Debout', 'la Poudre-Humide', 'la Tortue-Verte', 'le Serpent-Bleu', 'les Deux-Lunes', 'les Hurle-Tempête',
  ] },
};
