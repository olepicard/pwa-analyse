/**
 * Preloaded realistic demos, "Qui a dit quoi" comparative positions,
 * and local Boussole questions in the spirit of mypolitics.fr.
 */

export const SAMPLE_FICHES = [
  {
    id: 'sample-yt-retraites',
    platform: 'youtube',
    canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    youtubeId: null,
    title: 'Débat retraites & déficit public : décryptage d’un extrait viral',
    speaker: 'Extrait d’émission politique (Exemple)',
    analyzedAt: '2026-12-05T14:20:00.000Z',
    engineLabel: 'Fiche exemple · Format My Politics',
    topics: ['Retraites', 'Finances publiques', 'Pouvoir d’achat'],
    summary:
      'L’intervenant affirme que le système de retraites est excédentaire sans intervention de l’État et que la réforme ne répond qu’à une exigence budgétaire européenne. Le décryptage confronte ces affirmations aux rapports du Conseil d’orientation des retraites (COR) et de la Cour des comptes.',
    claims: [
      {
        quote: '« Les caisses de retraite sont excédentaires et le resteront pendant vingt ans sans réforme. »',
        verdict: 'nuanced',
        verdictLabel: 'Nuancé · Contexte manquant',
        explanation:
          'Si certains régimes ont dégagé des excédents ponctuels ces dernières années, les projections du COR montrent une trajectoire déficitaire à moyen terme selon les hypothèses de productivité et de chômage, notamment en incluant les subventions d’équilibre versées par l’État.',
        sources: [
          { label: 'COR — Rapport annuel sur les évolutions des retraites', url: 'https://www.cor-retraites.fr/' },
          { label: 'Cour des comptes — Situation financière des régimes', url: 'https://www.ccomptes.fr/' },
        ],
      },
      {
        quote: '« La France consacre plus de 13 % de son PIB aux pensions, un record européen. »',
        verdict: 'verified',
        verdictLabel: 'Vérifié',
        explanation:
          'Selon Eurostat et la DREES, la France figure effectivement parmi les pays de l’UE consacrant la part la plus élevée de son PIB aux dépenses de pensions (autour de 13,5 % à 14 % selon les années).',
        sources: [
          { label: 'DREES — Les retraités et les retraites', url: 'https://drees.solidarites-sante.gouv.fr/' },
          { label: 'Eurostat — Expenditure on pensions', url: 'https://ec.europa.eu/eurostat' },
        ],
      },
    ],
    rhetoric: [
      {
        technique: 'Chiffre absolu sans dénominateur',
        excerpt: 'Citer un excédent ponctuel d’une seule caisse pour l’ensemble du système.',
        explanation: 'Isoler un régime spécifique (comme l’Agirc-Arrco) masque les déséquilibres d’autres caisses et le poids des transferts publics.',
      },
      {
        technique: 'Faux dilemme',
        excerpt: '« C’est soit la baisse des pensions, soit le travail jusqu’à 67 ans. »',
        explanation: 'Réduit le débat à deux options alors que d’autres leviers existent (cotisations, emploi des seniors, fiscalité du capital, capitalisation partielle).',
      },
    ],
    perspectives: [
      {
        camp: 'Approche sociale & syndicale',
        argument: 'Met en avant la pénibilité, l’espérance de vie en bonne santé et propose d’élargir l’assiette des cotisations (salaires, dividendes, égalité salariale).',
      },
      {
        camp: 'Approche soutenabilité & libérale',
        argument: 'Insiste sur le ratio démographique actifs/retraités en baisse et la nécessité d’allonger la durée de cotisation pour préserver la compétitivité.',
      },
      {
        camp: 'Consensus économique indépendant',
        argument: 'Rappelle que l’équilibre dépend autant du taux d’emploi des 55-64 ans et de la croissance de la productivité que du seul âge légal.',
      },
    ],
    positions2027: [
      { family: 'Gauche (NFP / PS / LFI / Écolos)', stance: 'Abrogation de la réforme à 64 ans et retour vers 60-62 ans financé par cotisations et fiscalité.' },
      { family: 'Bloc central (Renaissance / MoDem / Horizons)', stance: 'Maintien du recul progressif à 64 ans complété par l’amélioration de l’emploi des seniors.' },
      { family: 'Droite (LR)', stance: 'Maintien de la réforme avec possibilité d’aller vers 65 ans et introduction d’une dose de capitalisation.' },
      { family: 'RN', stance: 'Opposition au recul à 64 ans ; priorité aux carrières longues et à la natalité, sous contrainte budgétaire.' },
    ],
  },
  {
    id: 'sample-ig-energie',
    platform: 'instagram',
    canonicalUrl: 'https://www.instagram.com/reel/C8exampleReel/',
    youtubeId: null,
    title: 'Reel Instagram : Coût du nucléaire vs renouvelables en France',
    speaker: 'Vidéo courte réseaux sociaux (Exemple)',
    analyzedAt: '2026-12-04T18:45:00.000Z',
    engineLabel: 'Fiche exemple · Format My Politics',
    topics: ['Énergie', 'Climat', 'Souveraineté'],
    summary:
      'Ce Reel de 45 secondes oppose frontalement l’énergie nucléaire et l’éolien/solaire sur le critère exclusif du coût du mégawattheure. L’analyse replace ces chiffres dans les scénarios complets de réseau modélisés par RTE.',
    claims: [
      {
        quote: '« L’électricité renouvelable est devenue gratuite à produire, le nucléaire coûte 3 fois plus cher. »',
        verdict: 'false',
        verdictLabel: 'Trompeur',
        explanation:
          'Comparer le seul coût marginal d’un panneau solaire en plein midi au coût complet du nouveau nucléaire (EPR2) omet les coûts de raccordement réseau, de stockage et de pilotage de l’intermittence documentés par RTE.',
        sources: [
          { label: 'RTE — Futurs énergétiques 2050', url: 'https://www.rte-france.com/' },
          { label: 'CRE — Coûts de production électrique', url: 'https://www.cre.fr/' },
        ],
      },
      {
        quote: '« La France émet déjà beaucoup moins de CO₂ par kWh que l’Allemagne. »',
        verdict: 'verified',
        verdictLabel: 'Vérifié',
        explanation:
          'Grâce à son parc nucléaire et hydraulique, l’intensité carbone de l’électricité française est nettement inférieure (généralement entre 20 et 60 gCO₂eq/kWh) à celle du mix allemand qui repose encore partiellement sur le gaz et le charbon.',
        sources: [
          { label: 'Electricity Maps / RTE éCO2mix', url: 'https://www.rte-france.com/eco2mix' },
        ],
      },
    ],
    rhetoric: [
      {
        technique: 'Montage rapide & appel à l’évidence',
        excerpt: 'Graphique tronqué sans axe zéro ni mention des coûts de système.',
        explanation: 'Un graphique tronqué amplifie visuellement un écart de coût tout en omettant les frais d’équilibrage du réseau.',
      },
    ],
    perspectives: [
      {
        camp: 'Pro-mix 100 % renouvelables',
        argument: 'Souligne la baisse rapide des coûts solaires/batteries et les risques de dérive budgétaire ou de retard des chantiers nucléaires.',
      },
      {
        camp: 'Pro-relance nucléaire + ENR',
        argument: 'Met en avant la pilotabilité bas-carbone du nucléaire pour assurer l’électrification industrielle et réduire la dépendance aux importations.',
      },
    ],
    positions2027: [
      { family: 'Écologistes / LFI', stance: 'Sortie programmée du nucléaire et accélération massive vers 100 % d’énergies renouvelables.' },
      { family: 'PCF / PS (nuancés)', stance: 'Mix associant nucléaire public et fort développement des renouvelables.' },
      { family: 'Bloc central / LR', stance: 'Construction de nouveaux réacteurs EPR2 couplée aux renouvelables et à la sobriété.' },
      { family: 'RN', stance: 'Priorité au nucléaire et moratoire sur l’éolien terrestre et maritime.' },
    ],
  },
];

export const COMPARATEUR_TOPICS = [
  {
    id: 'pouvoir-achat',
    label: 'Pouvoir d’achat & Salaires',
    context: 'Comment augmenter le revenu disponible face à l’inflation tout en préservant l’emploi et les comptes publics ?',
    camps: [
      {
        family: 'Gauche (LFI / Écolos / PCF)',
        summary: 'Hausse directe du SMIC (autour de 1 600 € net), indexation des salaires sur l’inflation, blocage ciblé des prix de première nécessité et hausse de la fiscalité sur les hauts patrimoines.',
        voteNote: 'Propositions de revalorisation du SMIC et d’impôt plancher sur les ultrariches défendues au Parlement.',
      },
      {
        family: 'Social-démocratie (PS / Place publique)',
        summary: 'Conférence salariale nationale, révision des allégements de cotisations patronales sur les bas salaires pour limiter les « trappes à bas salaires », et soutien ciblé aux ménages modestes.',
        voteNote: 'Soutien à des hausses ciblées du pouvoir d’achat combinées à une trajectoire budgétaire européenne.',
      },
      {
        family: 'Bloc central (Renaissance / MoDem / Horizons)',
        summary: 'Prime de partage de la valeur défiscalisée, baisse d’impôts sur la production, plein-emploi et réforme des allégements de charges pour favoriser la progression salariale.',
        voteNote: 'Mise en œuvre de la loi pouvoir d’achat (boucliers, revalorisation des prestations, prime Macron).',
      },
      {
        family: 'Droite (LR)',
        summary: 'Baisse des cotisations sur les salaires nets (« travailler plus pour gagner plus »), défiscalisation des heures supplémentaires et maîtrise de la dépense publique.',
        voteNote: 'Défense constante de la défiscalisation des heures supplémentaires et de la baisse des charges.',
      },
      {
        family: 'RN',
        summary: 'Baisse de la TVA sur l’énergie et les carburants (5,5 %), exonération de cotisations patronales pour les hausses de salaires jusqu’à +10 % (sous plafond) et suppression de l’impôt sur le revenu pour les moins de 30 ans.',
        voteNote: 'Amendements répétés sur la baisse de la TVA énergétique à l’Assemblée nationale.',
      },
    ],
  },
  {
    id: 'energie',
    label: 'Énergie & Climat',
    context: 'Quel mix énergétique pour atteindre la neutralité carbone en 2050 et garantir des prix stables aux ménages ?',
    camps: [
      {
        family: 'Écologistes / LFI',
        summary: 'Planification écologique, rénovation thermique massive des logements, développement accéléré du solaire et de l’éolien, et sortie à terme du nucléaire.',
        voteNote: 'Opposition aux textes d’accélération du nouveau nucléaire ; priorité aux renouvelables.',
      },
      {
        family: 'Bloc central / LR',
        summary: 'Programme de nouveaux réacteurs EPR2, prolongation des réacteurs existants au-delà de 50 ans, couplés à l’éolien en mer, au solaire et au développement du rail.',
        voteNote: 'Adoption de la loi d’accélération du nucléaire et des renouvelables.',
      },
      {
        family: 'RN',
        summary: 'Relance massive du nucléaire, moratoire sur l’éolien et retrait de certaines contraintes du Pacte vert européen jugées pénalisantes pour l’industrie et l’agriculture.',
        voteNote: 'Soutien au nucléaire, opposition systématique aux projets éoliens.',
      },
    ],
  },
  {
    id: 'securite-immigration',
    label: 'Immigration & Sécurité',
    context: 'Comment concilier maîtrise des flux migratoires, besoins de main-d’œuvre, accueil et sécurité du quotidien ?',
    camps: [
      {
        family: 'Gauche (NFP)',
        summary: 'Régularisation des travailleurs sans papiers dans les métiers en tension, renforcement des moyens de l’accueil et de la justice, et police de proximité.',
        voteNote: 'Opposition ferme à la loi immigration et rejet de la préférence nationale.',
      },
      {
        family: 'Bloc central',
        summary: 'Équilibre « fermeté et intégration » : accélération des OQTF pour les délinquants étrangers, apprentissage du français, et titres « métiers en tension » encadrés.',
        voteNote: 'Vote du texte issu de la CMP (avec des réserves internes sur certaines mesures censurées ensuite par le Conseil constitutionnel).',
      },
      {
        family: 'Droite (LR) & RN',
        summary: 'Quotas annuels votés par le Parlement, restriction de l’accès aux aides sociales (délai de carence ou priorité nationale pour le RN), rétablissement des frontières nationales et peines planchers.',
        voteNote: 'Durcissement des conditions d’accès au séjour et au regroupement familial.',
      },
    ],
  },
  {
    id: 'europe',
    label: 'Europe & Souveraineté',
    context: 'Quel degré d’intégration européenne en matière budgétaire, industrielle, commerciale et de défense ?',
    camps: [
      {
        family: 'Bloc central / PS / Écolos',
        summary: 'Fédéralisme pragmatique ou Europe puissance : emprunts communs pour la transition écologique et la défense, règle de majorité qualifiée élargie et politique industrielle commune.',
        voteNote: 'Soutien aux plans de relance européens et à l’élargissement encadré.',
      },
      {
        family: 'LR',
        summary: 'Europe des nations attachée au marché unique et aux frontières extérieures fortes, tout en s’opposant à de nouveaux transferts de souveraineté fiscale.',
        voteNote: 'Défense des règles de discipline budgétaire et de la réciprocité commerciale.',
      },
      {
        family: 'LFI & RN (lignes distinctes)',
        summary: 'LFI prône la désobéissance aux traités néolibéraux en cas de blocage social tout en restant dans l’UE ; le RN défend une « Europe des nations » avec primauté du droit national sur le droit européen.',
        voteNote: 'Critique récurrente des accords de libre-échange et des règles budgétaires européennes.',
      },
    ],
  },
];

export const BOUSSOLE_QUESTIONS = [
  {
    id: 'q1',
    axis: 'economic',
    statement: 'Il faut augmenter fortement le SMIC et renforcer la fiscalité sur les hauts patrimoines pour réduire les inégalités.',
  },
  {
    id: 'q2',
    axis: 'economic',
    statement: 'Pour relancer l’activité, il vaut mieux baisser les impôts de production et les cotisations sur les salaires plutôt qu’augmenter les dépenses publiques.',
  },
  {
    id: 'q3',
    axis: 'energy',
    statement: 'La France doit investir massivement dans de nouveaux réacteurs nucléaires pour décarboner son économie.',
  },
  {
    id: 'q4',
    axis: 'europe',
    statement: 'L’Union européenne doit disposer d’un budget et d’une défense intégrée plus forts, quitte à partager davantage de souveraineté.',
  },
  {
    id: 'q5',
    axis: 'society',
    statement: 'L’accueil et la régularisation des travailleurs étrangers dans les métiers en tension doivent être facilités.',
  },
  {
    id: 'q6',
    axis: 'institutions',
    statement: 'Le référendum d’initiative citoyenne (RIC) et la proportionnelle doivent être généralisés, même au risque d’une moindre stabilité gouvernementale.',
  },
];

export const BOUSSOLE_PROFILES = [
  {
    id: 'gauche-radicale',
    label: 'Gauche de transformation sociale & écologique',
    weights: { q1: 2, q2: -2, q3: -2, q4: -1, q5: 2, q6: 2 },
  },
  {
    id: 'social-democratie',
    label: 'Social-démocratie & Écologie réformiste',
    weights: { q1: 1, q2: -1, q3: 0, q4: 2, q5: 1, q6: 1 },
  },
  {
    id: 'centre-liberal',
    label: 'Centre libéral & pro-européen',
    weights: { q1: -1, q2: 2, q3: 2, q4: 2, q5: 0, q6: -1 },
  },
  {
    id: 'droite-conservatrice',
    label: 'Droite républicaine & budgétaire',
    weights: { q1: -2, q2: 2, q3: 2, q4: 0, q5: -1, q6: -1 },
  },
  {
    id: 'souverainiste-national',
    label: 'Courant national & souverainiste',
    weights: { q1: 0, q2: 0, q3: 2, q4: -2, q5: -2, q6: 2 },
  },
];
