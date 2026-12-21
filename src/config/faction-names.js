/**
 * Rôle : Noms inventés des factions, dans l'esprit « Poudre et voiles » (1450 à 1650) : pays aux sonorités du monde entier pour les nations, peuples et surnoms de clan pour les tribus.
 * Exports : NATION_NAMES, BOT_NAMES.
 * Dépendances : aucune. Table de données : noms au singulier, 14 caractères au plus, sans doublon.
 */

// Nations : noms de pays, de couronnes et de cités marchandes
export const NATION_NAMES = [
  // Royaumes et duchés de l'ouest
  'Valbrune', 'Castelmar', 'Sérignac', 'Brévonne', 'Marcheval', 'Rive-Haute', 'Belvaux', 'Fontclair', 'Véranne', 'Rochetour',
  'Sablefort', 'Alverne', 'Vaux-le-Lac', 'Montfaucré', 'Aubremer', 'Clairmarche', 'Orvanne', 'Haute-Lisse', 'Tourvielle', 'Gravenoise',
  // Principautés et ligues marchandes du centre
  'Osterland', 'Lindenmark', 'Dornbach', 'Falkenried', 'Weissenmark', 'Hohenwald', 'Rabenstadt', 'Grauland', 'Sternau', 'Eichenmark',
  'Kronberg', 'Altenmoor', 'Wolfsmark', 'Brandau', 'Vesterhaag', 'Zandermark', 'Oudewaal', 'Grevendam', 'Merwijk', 'Kaltensee',
  // Couronnes du nord
  'Nordholm', 'Grimstad', 'Korsholm', 'Skjoldmark', 'Vinterborg', 'Hallmark', 'Ulvdal', 'Frosthavn', 'Jarnsund', 'Tornvik',
  'Ravnmark', 'Eldarvik', 'Strandholm', 'Isbergen', 'Haldoria', 'Kelmarna', 'Savolinna', 'Tuorela', 'Varjaland', 'Lohjamaa',
  // Couronnes de la péninsule
  'Almarilla', 'Torrealba', 'Villanera', 'Castrovera', 'Monteluz', 'Salvatierra', 'Peñaroja', 'Riosanto', 'Belmarosa', 'Aldaría',
  'Navarosa', 'Santarosa', 'Lusamar', 'Vilamor', 'Douramar', 'Campoverde', 'Serranova', 'Algavira', 'Montesol', 'Estrelada',
  // Cités et seigneuries du midi
  'Montefosca', 'Rocalba', 'Valdoria', 'Portavento', 'Serravalle', 'Lagomare', 'Belcastro', 'Altamonte', 'Fiorenzana', 'Torremare',
  'Calavria', 'Vescona', 'Marantino', 'Ombrosa', 'Santelmo', 'Aquilona', 'Terranera', 'Pietradoro', 'Castelvento', 'Morosina',
  // Grands-duchés et voïvodies de l'est
  'Solvénie', 'Volgorad', 'Karpovie', 'Zagorovie', 'Belogora', 'Radomirie', 'Krasnovie', 'Velimirie', 'Dobravie', 'Morovar',
  'Tcherniva', 'Stanoslavie', 'Zemgorod', 'Polanovie', 'Ruskova', 'Drakovar', 'Lubomirie', 'Szekelvar', 'Kérovar', 'Ostrograd',
  // Îles et landes de l'océan
  'Ashmere', 'Kingsmoor', 'Dunhallow', 'Wexmoor', 'Thornwick', 'Blackmere', 'Glenmorra', 'Strathmoor', 'Carrowmere', 'Kildrennan',
  'Penhallow', 'Aberwen', 'Llanmoor', 'Tregarth', 'Ravensmoor', 'Eastmarch', 'Inverloch', 'Dunmorra', 'Fairhaven', 'Stormhold',
  // Sultanats et khanats
  'Karadoran', 'Altinova', 'Yildizar', 'Demirkhan', 'Sarayova', 'Kizilova', 'Bozkirie', 'Tashkhanie', 'Khorazan', 'Mirabad',
  'Zarafshane', 'Firuzane', 'Gulzaman', 'Shahrazan', 'Ardavane', 'Turanshah', 'Sevindjan', 'Kalmistan', 'Orzhanie', 'Bahramabad',
  // Émirats et cités du désert
  'Qasr-Amar', 'Al-Zahira', 'Dar-Salim', 'Tazmira', 'Azaghane', 'Ouarzamir', 'Sidi-Marar', 'Nadjira', 'Al-Mansar', 'Qamarane',
  'Hadramar', 'Zafirane', 'Bahr-Nour', 'Safiyane', 'Marsa-Kebira', 'Djebel-Nour', 'Wadirane', 'Tamazgane', 'Al-Rimal', 'Yamarane',
  // Royaumes d'épices et de mousson
  'Rajavane', 'Vijayanar', 'Chandrapali', 'Malabarane', 'Suryagarh', 'Devanagar', 'Kalindara', 'Mahendrapali', 'Indrapali', 'Ratnagarh',
  'Golkandar', 'Jayamandir', 'Kondavar', 'Simhagarh', 'Nilapour', 'Samudrapour', 'Vasantara', 'Ashokane', 'Padmanagar', 'Vikramgarh',
  // Empires et shogunats du levant
  'Tianshan-Fu', 'Longhai', 'Jinzhou-Lo', 'Baishan', 'Hailong', 'Yunzhao', 'Xianyue', 'Donghe', 'Kuromatsu', 'Shirakawa-No',
  'Akitsuma', 'Tsukimori', 'Hoshigawa', 'Takamine', 'Minakuni', 'Haneul', 'Seorang', 'Baekhan', 'Choryang', 'Hwangsan',
  // Royaumes de la jungle et des détroits
  'Ayuravane', 'Suvarnapali', 'Lanxane', 'Champavane', 'Angkorane', 'Dai-Phuong', 'Phra-Suryan', 'Srivayane', 'Majarupa', 'Selarang',
  'Tanjungar', 'Makalane', 'Kotaraja', 'Bandamar', 'Raya-Lumut', 'Sulawar', 'Mandalaya', 'Pegunane', 'Taungwara', 'Hanthavane',
  // Royaumes de l'or et des grands fleuves
  'Songharé', 'Mandoubara', 'Wagadara', 'Kanémara', 'Zanfaru', 'Osantara', 'Dahalou', 'Oyorane', 'Béninka', 'Kombolo',
  'Loangara', 'Ndoumbala', 'Monomara', 'Zimbaré', 'Kilwambé', 'Mombarane', 'Aksoulem', 'Gondarie', 'Merowane', 'Timbalka',
  // Empires et confédérations du ponant
  'Tenocalco', 'Tlaxcora', 'Texcolan', 'Xochimar', 'Mayalpan', 'Chichenal', 'Tikalan', 'Cuzcaya', 'Tawanqori', 'Quitolan',
  'Chanquilla', 'Tiwanara', 'Muiscaya', 'Bacatane', 'Arawana', 'Cahomani', 'Onontara', 'Wabanéki', 'Algomera', 'Missawane',
];

// Tribus : peuples aux noms brefs et rudes, puis surnoms de clans et de bandes
export const BOT_NAMES = [
  // Steppes et hauts plateaux
  'Karagaï', 'Tolgouth', 'Ouldar', 'Boroktaï', 'Jourgan', 'Temuk', 'Sagaïr', 'Ordouk', 'Khaldoun-Or', 'Naïzak',
  'Tarbagh', 'Ulaghan', 'Kouryen', 'Chagour', 'Bourghut', 'Dzoural', 'Altaghan', 'Kiptouk', 'Onggour', 'Torgaï',
  'Yesuk', 'Bargoun', 'Soukhaï', 'Mergaï', 'Kerouk', 'Tuvshin-Or', 'Aïmagh', 'Batourk', 'Sarigh', 'Kumandaï',
  'Djebugaï', 'Eltemish', 'Qoraltaï', 'Tengouz', 'Ouzdeken', 'Bolortaï', 'Ögötaï', 'Arslouk', 'Kökbaï', 'Tumenggi',
  'Zargouth', 'Bayantaï',
  // Toundra et forêts froides
  'Nenukta', 'Sivalik', 'Inuvak', 'Tchouvenn', 'Koragin', 'Evelkin', 'Saamuk', 'Yakourim', 'Ostelga', 'Volgounn',
  'Kamcheva', 'Aliounik', 'Selkouri', 'Nivelokh', 'Permelk', 'Lappelka', 'Kvennu', 'Suovara', 'Karjuna', 'Vepsilo',
  'Zyrnak', 'Oukvalik', 'Tuktuvak', 'Naskaluk', 'Anuriq', 'Ulkhanek', 'Tikhiri', 'Sednaq', 'Qalupik', 'Nanurak',
  'Oumiavik', 'Tulukaq', 'Siqiniq', 'Pukkamo', 'Hiidenko', 'Otsovar', 'Kalmatsu', 'Taïgouran', 'Hallakorpi', 'Ismerok',
  'Joutsela', 'Mourmelk',
  // Désert et oasis
  'Zenagoum', 'Tamachel', 'Ouled-Rih', 'Beni-Zar', 'Aït-Oumel', 'Beni-Sakr', 'Ouled-Nahr', 'Aït-Yazil', 'Haratoun', 'Kel-Azrou',
  'Kel-Tamat', 'Beni-Harr', 'Ghourab', 'Rouwaïk', 'Shamroukh', 'Zaghrit', 'Toubaren', 'Imzad', 'Kel-Ounan', 'Aït-Sefroun',
  'Ouled-Dib', 'Beni-Raml', 'Tidikel', 'Azgherou', 'Siwanit', 'Garamouz', 'Massouf', 'Nefzoul', 'Kabraoui', 'Mzaroun',
  'Beni-Ghazal', 'Aït-Tafat', 'Ouled-Sahm', 'Kel-Essouf', 'Tazrouk', 'Beni-Jammal', 'Idjeraz', 'Ouled-Najm',
  // Savanes et forêts chaudes
  'Dagoumbé', 'Mossiba', 'Bambélou', 'Senékoro', 'Massounga', 'Tourkélo', 'Sambélé', 'Zoulindé', 'Kholumba', 'Ndebwa',
  'Lobiré', 'Tiwoko', 'Nupélé', 'Fanguélou', 'Tekoumba', 'Kalonga', 'Mbundélé', 'Ovankissa', 'Hiroumba', 'Makwélé',
  'Nyamwira', 'Soukalimba', 'Dinkoro', 'Nouambé', 'Shiloumé', 'Azandjo', 'Oromazi', 'Danakélé', 'Sereïko', 'Kroubala',
  'Wolambé', 'Kiboundo', 'Djoumari', 'Tchokélo', 'Bawoundé', 'Yacoumbé', 'Gbandoro', 'Ouroumé', 'Lingombé', 'Zambouko',
  'Koumbalé', 'Mandoulo', 'Jabari-So', 'Obankolé',
  // Montagnes et vallées d'altitude
  'Lezgoul', 'Tchervadi', 'Avaruk', 'Oskhari', 'Svanoul', 'Khevzar', 'Pashkoum', 'Kalarash', 'Baltorok', 'Hourzaï',
  'Gouroungsé', 'Tamdzong', 'Sherdawa', 'Lepkhang', 'Bhotkhang', 'Khamdzé', 'Golokpé', 'Naxiwé', 'Yikong', 'Miaolang',
  'Lisourou', 'Akhoun', 'Kareddin', 'Shanlu', 'Nagaroung', 'Mizoung', 'Santhoum', 'Gondelo', 'Bhilaou', 'Todarou',
  'Drokyang', 'Tsangpé', 'Zanskou', 'Chitraloun', 'Ladoumé', 'Dolpowa', 'Khyimgar', 'Rongdzé', 'Tashigoum', 'Dzongri',
  'Kharkoum', 'Nyimalé',
  // Îles et lagons
  'Tangarua', 'Moanaki', 'Rarotéa', 'Tahu-Nui', 'Motu-Hina', 'Hokulani', 'Aoterua', 'Fenua-Loa', 'Vavaïno', 'Niuloa',
  'Kirimaki', 'Palauro', 'Yapaluk', 'Chamolua', 'Dayaluk', 'Ibaloï', 'Torakaya', 'Bugalo', 'Asmaruk', 'Danirua',
  'Igoramba', 'Ilugalo', 'Morokani', 'Visalaya', 'Batakoro', 'Niasuwa', 'Mentalé', 'Aïnomori', 'Ryukemi', 'Emishiro',
  'Kaïmanalo', 'Ulu-Moana', 'Pahuanu', 'Oroféna', 'Manu-Tea', 'Lagimoa', 'Wakahiva', 'Hinaroa', 'Tiki-Roa', 'Vaïmaku',
  'Lontaru', 'Pulau-Api',
  // Plaines et forêts du ponant
  'Tahkoda', 'Lakonwi', 'Ogawissa', 'Chenawee', 'Arawapi', 'Kiwanee', 'Komawah', 'Apawichi', 'Navakonee', 'Hopitan',
  'Zunakah', 'Mohawesi', 'Shonewa', 'Païwuta', 'Mantahoka', 'Hawidah', 'Tlinakoï', 'Salwanee', 'Chinakwa', 'Kriwahé',
  'Ojikwa', 'Hurontay', 'Mokawihe', 'Semawino', 'Choktalee', 'Nachiwa', 'Tuskawee', 'Osagimi', 'Pawishna', 'Mandawika',
  'Wapekona', 'Minotchee', 'Tahanka', 'Wichapi', 'Onawissa', 'Ketchiwa', 'Sikomak', 'Nahimana', 'Wenonka', 'Istachee',
  'Chaskawin', 'Mahkasan',
  // Selves, cordillères et pampas
  'Tupinaré', 'Guaraïmé', 'Chavantimo', 'Yanoméri', 'Tikunapo', 'Shuarimé', 'Jivaruna', 'Borouré', 'Karajuri', 'Kayapiti',
  'Malpuché', 'Tehuanko', 'Puelcura', 'Onashaga', 'Yahgalum', 'Aymaluri', 'Urokilla', 'Chankapi', 'Mochalco', 'Taïruma',
  'Karibuna', 'Tainokwa', 'Lokumati', 'Wararoé', 'Otomixtli', 'Zapolán', 'Mixtoco', 'Puréchalé', 'Huitzoc', 'Yaquimé',
  'Quechoral', 'Ocelotzin', 'Itzamatul', 'Ayahuari', 'Paranaïma', 'Xinguru', 'Caripuro', 'Tzompan', 'Iguarimé', 'Anahuasi',
  'Sachayoc', 'Curimba',
  // Landes, marais et vieux clans
  'Mac-Dorran', 'Mac-Brennoch', 'O-Kerrigar', 'O-Dalaigh', 'Mac-Tarvish', 'Mac-Ruadan', 'O-Fearghal', 'Bran-Dour', 'Kerloar', 'Tregor-Du',
  'Morvarc', 'Penn-Braz', 'Dunvel', 'Skarrag', 'Haldrung', 'Ulfgar', 'Thorgrim', 'Bjarnak', 'Hrafnir', 'Gunnvald',
  'Vendrik', 'Obodryn', 'Soravik', 'Kachoumba', 'Drevlok', 'Krivorok', 'Zaporok', 'Haïdemak', 'Morlagan', 'Uskelj',
  'Baskarri', 'Etxegor', 'Mac-Fallon', 'Gwenvred', 'Karn-Ruz', 'Tormund', 'Zagrevik', 'Volkhov-Ra',
  // Surnoms de clans et de bandes
  'Corne-Noire', 'Loup-Gris', 'Main-Rouge', 'Barbe-Rousse', 'Dent-de-Fer', 'Œil-Blanc', 'Crâne-Fendu', 'Griffe-d’Ours', 'Aile-de-Freux', 'Pied-Léger',
  'Brise-Lance', 'Tranche-Vent', 'Brûle-Lande', 'Croque-Loup', 'Casse-Heaume', 'Perce-Brume', 'Fend-la-Bise', 'Mange-Terre', 'Boit-la-Pluie', 'Garde-Feu',
  'Longue-Pique', 'Vieille-Hache', 'Noire-Mèche', 'Sang-de-Cerf', 'Peau-d’Élan', 'Patte-de-Lynx', 'Hermine-Grise', 'Bec-de-Faucon', 'Tête-de-Bois', 'Cœur-de-Roche',
  'Sans-Bannière', 'Sans-Seigneur', 'Sans-Repos', 'Fils-du-Vent', 'Fils-d’Orage', 'Fille-du-Sable', 'Né-du-Givre', 'Marche-la-Nuit', 'Chante-Guerre', 'Trois-Rivières',
  'Sept-Feux', 'Neuf-Tentes', 'Haute-Fumée', 'Cendre-Froide', 'Pierre-Levée', 'Ronce-Noire', 'Vipère-d’Or', 'Sanglier-Noir', 'Cheval-Pâle', 'Aigle-Borgne',
  'Ours-Dormant', 'Cerf-Blanc', 'Tortue-Verte', 'Jaguar-Gris', 'Serpent-Bleu', 'Bison-Rouge', 'Chacal-Roux', 'Héron-Noir', 'Requin-Pâle', 'Tigre-Maigre',
  'Vent-Debout', 'Lame-Courbe', 'Dague-Rouillée', 'Mousquet-Noir', 'Poudre-Humide', 'Voile-Déchirée', 'Ancre-Brisée', 'Deux-Lunes', 'Lune-Rousse', 'Soleil-Noir',
  'Étoile-Morte', 'Hurle-Tempête', 'Coupe-Gorge', 'Saute-Ravin', 'Dort-Debout', 'Rit-du-Diable', 'Gratte-Tombe', 'Passe-Muraille', 'Tord-Fer', 'Mord-la-Neige',
  'Os-Blanchi', 'Sel-Amer', 'Miel-Sauvage', 'Racine-Rouge', 'Écorce-Grise', 'Mousse-Noire', 'Fougère-d’Or', 'Grand-Tambour', 'Tambour-Fendu', 'Cor-Brisé',
  'Masque-d’Os', 'Masque-Peint', 'Plume-Rouge', 'Plume-d’Aigle', 'Collier-d’Os', 'Bras-Tatoué', 'Front-Peint', 'Natte-Longue', 'Dernier-Feu', 'Premier-Givre',
];
