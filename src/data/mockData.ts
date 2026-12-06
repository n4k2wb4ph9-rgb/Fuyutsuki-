export interface ArtTheme {
  from: string;
  via: string;
  to: string;
  accent: string;
  motif: 'blades' | 'portal' | 'titan' | 'crown' | 'aurora' | 'eclipse' | 'cyber' | 'prism';
}

export interface EpisodeItem {
  number: number;
  title: string;
  duration: string;
  description: string;
  imageUrl?: string;
  artTheme: ArtTheme;
}

export interface SeasonData {
  seasonNumber: number;
  label: string;
  episodes: EpisodeItem[];
}

export interface CastMember {
  id: string;
  initials: string;
  name: string;
  character: string;
  imageUrl?: string;
  accentColor?: string;
}

export interface TrailerItem {
  id: string;
  title: string;
  duration?: string;
  thumbnailUrl?: string;
  url?: string;
}

export interface RelatedAnimePreview {
  id: string;
  title: string;
  nativeTitle?: string;
  posterUrl?: string;
  genre?: string;
  relationType?: string;
}

export interface ExternalLinkItem {
  site: string;
  url: string;
}

export interface AnimeEntry {
  id: string;
  title: string;
  subtitle?: string;
  nativeTitle?: string;
  logoTitle?: string;
  logoUrl?: string;
  mediaFormat?: 'TV' | 'MOVIE';
  rawFormat?: string;
  averageScore?: number;
  director?: string;
  writer?: string;
  genre: string;
  genres: string[];
  categoryLabel: string;
  releaseYear: string;
  season?: string;
  source?: string;
  status?: string;
  totalEpisodes?: number;
  episodeDurationMinutes?: number;
  contentAdvisories?: string[];
  rating: string;
  studio: string;
  regionOfOrigin: string;
  badges: string[];
  synopsis: string;
  posterUrl?: string;
  bannerImage?: string;
  heroUrl?: string;
  artTheme: ArtTheme;
  seasons: SeasonData[];
  trailers?: TrailerItem[];
  relatedIds: string[];
  relatedItems?: RelatedAnimePreview[];
  externalLinks?: ExternalLinkItem[];
  cast: CastMember[];
}

export const ANIME_CATALOG: Record<string, AnimeEntry> = {
  'solo-leveling': {
    id: 'solo-leveling',
    title: 'Solo Leveling',
    logoTitle: 'SOLO LEVELING',
    genre: 'Action',
    genres: ['Anime', 'Action', 'Dark Fantasy'],
    categoryLabel: 'TV Show • Anime • Action',
    releaseYear: '2024',
    rating: 'TV-MA',
    studio: 'A-1 Pictures',
    regionOfOrigin: 'Japan',
    badges: ['HD', 'SUB', 'DUB', 'CC'],
    synopsis:
      'In a world where awakened hunters must battle deadly monsters to protect humanity, Sung Jinwoo—notoriously known as the Weakest Hunter of All Mankind—survives a brutal double dungeon and awakens a mysterious System that grants him the unique ability to level up without limits.',
    posterUrl: '/src/assets/images/poster_solo_leveling_1796002474398.jpg',
    heroUrl: '/src/assets/images/hero_solo_leveling_1796002474696.jpg',
    artTheme: { from: '#050A1F', via: '#0E1F47', to: '#000000', accent: '#0A84FF', motif: 'portal' },
    seasons: [
      {
        seasonNumber: 1,
        label: 'Season 1',
        episodes: [
          {
            number: 1,
            title: "I'm Used to It",
            duration: '22m',
            description:
              'Over a decade after dimensional gates began opening across Earth, E-rank hunter Sung Jinwoo risks his life in low-tier raids just to pay his mother’s hospital bills.',
            imageUrl: '/src/assets/images/hero_solo_leveling_1796002474696.jpg',
            artTheme: { from: '#07112B', via: '#10204A', to: '#000000', accent: '#0A84FF', motif: 'portal' },
          },
          {
            number: 2,
            title: 'If I Had One More Chance',
            duration: '23m',
            description:
              'Trapped inside the Cartenon Temple with colossal stone statues, Jinwoo deciphers the three commandments as the raid party faces annihilation.',
            imageUrl: '/src/assets/images/poster_solo_leveling_1796002474398.jpg',
            artTheme: { from: '#0A1328', via: '#162750', to: '#000000', accent: '#3B82F6', motif: 'eclipse' },
          },
          {
            number: 3,
            title: "It's Like a Game",
            duration: '23m',
            description:
              'Waking up in a hospital bed with every limb restored, Jinwoo discovers an invisible quest window floating before his eyes—and a penalty zone if he refuses.',
            artTheme: { from: '#060F24', via: '#122652', to: '#000000', accent: '#60A5FA', motif: 'cyber' },
          },
          {
            number: 4,
            title: "I've Gotta Get Stronger",
            duration: '24m',
            description:
              'Armed with a mysterious instant dungeon key, Jinwoo enters Hapjeong Subway Station alone to test his newfound stats against armored lycans.',
            artTheme: { from: '#071330', via: '#0B1D4A', to: '#05070E', accent: '#0A84FF', motif: 'blades' },
          },
        ],
      },
      {
        seasonNumber: 2,
        label: 'Season 2',
        episodes: [
          {
            number: 1,
            title: "You Aren't E-Rank, Are You",
            duration: '24m',
            description:
              'Following his job change into the Shadow Monarch, Jinwoo joins a White Tiger Guild training raid that suddenly transforms into a deadly Red Gate.',
            imageUrl: '/src/assets/images/hero_solo_leveling_1796002474696.jpg',
            artTheme: { from: '#09102A', via: '#1B1F4A', to: '#000000', accent: '#6366F1', motif: 'portal' },
          },
          {
            number: 2,
            title: 'I Suppose You Aren’t Aware',
            duration: '24m',
            description:
              'Inside the frozen forest of the Red Gate, Jinwoo commands his shadow soldiers against ice elves while high-ranking hunters watch from outside.',
            artTheme: { from: '#08182E', via: '#102C4F', to: '#000000', accent: '#38BDF8', motif: 'blades' },
          },
        ],
      },
    ],
    relatedIds: ['jujutsu-kaisen', 'overlord', 'kaiju-no-8', 'frieren'],
    cast: [
      { id: 'c-tb', initials: 'TB', name: 'Taito Ban', character: 'Sung Jinwoo' },
      { id: 'c-gn', initials: 'GN', name: 'Genta Nakamura', character: 'Yoo Jinho' },
      { id: 'c-hm', initials: 'HM', name: 'Haruna Mikawa', character: 'Sung Jinah' },
      { id: 'c-ru', initials: 'RU', name: 'Reina Ueda', character: 'Cha Hae-In' },
      { id: 'c-dh', initials: 'DH', name: 'Daisuke Hirakawa', character: 'Choi Jong-In' },
    ],
  },
  'kaiju-no-8': {
    id: 'kaiju-no-8',
    title: 'Kaiju No. 8',
    logoTitle: 'KAIJU NO. 8',
    genre: 'Sci-Fi',
    genres: ['Anime', 'Sci-Fi', 'Action'],
    categoryLabel: 'TV Show • Sci-Fi • Action',
    releaseYear: '2024',
    rating: 'TV-14',
    studio: 'Production I.G',
    regionOfOrigin: 'Japan',
    badges: ['HD', 'SUB', 'DUB', 'CC'],
    synopsis:
      'In a Japan besieged by colossal monsters, cleanup crew worker Kafka Hibino dreams of joining the elite Defense Force—until a parasitic creature transforms him into the very threat humanity fears most: Kaiju No. 8.',
    posterUrl: '/src/assets/images/poster_kaiju_eight_1796002475173.jpg',
    heroUrl: '/src/assets/images/poster_kaiju_eight_1796002475173.jpg',
    artTheme: { from: '#241008', via: '#3B190C', to: '#0C0806', accent: '#F97316', motif: 'titan' },
    seasons: [
      {
        seasonNumber: 1,
        label: 'Season 1',
        episodes: [
          {
            number: 1,
            title: 'The Man Who Became a Kaiju',
            duration: '24m',
            description:
              'Kafka Hibino works tirelessly dismantling fallen kaiju carcasses until an unexpected encounter leaves him with monstrous strength.',
            imageUrl: '/src/assets/images/poster_kaiju_eight_1796002475173.jpg',
            artTheme: { from: '#241008', via: '#3B190C', to: '#0C0806', accent: '#F97316', motif: 'titan' },
          },
          {
            number: 2,
            title: 'The Kaiju Who Defeats Kaiju',
            duration: '23m',
            description:
              'Hiding his transformation from the Defense Force, Kafka teams up with rookie Reno Ichikawa ahead of the physical exam.',
            artTheme: { from: '#1D120B', via: '#342014', to: '#000000', accent: '#FB923C', motif: 'cyber' },
          },
        ],
      },
    ],
    relatedIds: ['solo-leveling', 'overlord', 'chainsaw-man'],
    cast: [
      { id: 'c-mf', initials: 'MF', name: 'Masaya Fukunishi', character: 'Kafka Hibino' },
      { id: 'c-as', initials: 'AS', name: 'Asami Seto', character: 'Mina Ashiro' },
      { id: 'c-wk', initials: 'WK', name: 'Wataru Katoh', character: 'Reno Ichikawa' },
    ],
  },
  overlord: {
    id: 'overlord',
    title: 'Overlord',
    logoTitle: 'OVERLORD',
    genre: 'Dark Fantasy',
    genres: ['Anime', 'Dark Fantasy', 'Action'],
    categoryLabel: 'TV Show • Dark Fantasy • Action',
    releaseYear: '2022',
    rating: 'TV-MA',
    studio: 'Madhouse',
    regionOfOrigin: 'Japan',
    badges: ['HD', 'SUB', 'DUB', 'CC'],
    synopsis:
      'When the popular virtual-reality game YGGDRASIL shuts down its servers forever, devoted player Momonga refuses to log out—only to find the Great Tomb of Nazarick transported into a living new world where NPCs awaken with minds of their own.',
    posterUrl: '/src/assets/images/poster_overlord_1796002475256.jpg',
    heroUrl: '/src/assets/images/poster_overlord_1796002475256.jpg',
    artTheme: { from: '#22090F', via: '#38111B', to: '#090507', accent: '#E11D48', motif: 'crown' },
    seasons: [
      {
        seasonNumber: 1,
        label: 'Season 1',
        episodes: [
          {
            number: 1,
            title: 'End and Beginning',
            duration: '24m',
            description:
              'Momonga awaits the final midnight server shutdown inside the throne room of Nazarick, only to discover reality has shifted.',
            imageUrl: '/src/assets/images/poster_overlord_1796002475256.jpg',
            artTheme: { from: '#22090F', via: '#38111B', to: '#090507', accent: '#E11D48', motif: 'crown' },
          },
          {
            number: 2,
            title: 'Floor Guardians',
            duration: '24m',
            description:
              'Summoning the Floor Guardians to the amphitheater, Ainz tests their loyalty while planning his first reconnaissance beyond the tomb.',
            artTheme: { from: '#1A070C', via: '#2C0E16', to: '#000000', accent: '#F43F5E', motif: 'eclipse' },
          },
        ],
      },
    ],
    relatedIds: ['solo-leveling', 'kaiju-no-8', 'frieren'],
    cast: [
      { id: 'c-sh', initials: 'SH', name: 'Satoshi Hino', character: 'Ainz Ooal Gown' },
      { id: 'c-yh', initials: 'YH', name: 'Yumi Hara', character: 'Albedo' },
      { id: 'c-su', initials: 'SU', name: 'Sumire Uesaka', character: 'Shalltear' },
    ],
  },
  frieren: {
    id: 'frieren',
    title: "Frieren: Beyond Journey's End",
    logoTitle: 'FRIEREN',
    genre: 'Fantasy',
    genres: ['Anime', 'Fantasy', 'Adventure'],
    categoryLabel: 'TV Show • Fantasy • Adventure',
    releaseYear: '2023',
    rating: 'TV-14',
    studio: 'Madhouse',
    regionOfOrigin: 'Japan',
    badges: ['HD', 'SUB', 'DUB', 'CC'],
    synopsis:
      'After a ten-year quest to defeat the Demon King alongside her mortal companions, the nearly immortal elven mage Frieren embarks on a quiet new journey decades later to understand human memory, grief, and connection.',
    posterUrl: '/src/assets/images/poster_aurora_mage_1796002475260.jpg',
    heroUrl: '/src/assets/images/poster_aurora_mage_1796002475260.jpg',
    artTheme: { from: '#081D1A', via: '#103531', to: '#050A0A', accent: '#34D399', motif: 'aurora' },
    seasons: [
      {
        seasonNumber: 1,
        label: 'Season 1',
        episodes: [
          {
            number: 1,
            title: 'The Journey’s End',
            duration: '26m',
            description:
              'Fifty years after the hero party’s triumph, Frieren returns to the capital for a meteor shower and confronts the swift passage of mortal time.',
            imageUrl: '/src/assets/images/poster_aurora_mage_1796002475260.jpg',
            artTheme: { from: '#081D1A', via: '#103531', to: '#050A0A', accent: '#34D399', motif: 'aurora' },
          },
          {
            number: 2,
            title: 'It Didn’t Have to Be Magic',
            duration: '24m',
            description:
              'Taking on young apprentice Fern, Frieren travels through quiet northern forests searching for rare grimoires and forgotten spells.',
            artTheme: { from: '#0A211F', via: '#143836', to: '#000000', accent: '#6EE7B7', motif: 'prism' },
          },
        ],
      },
    ],
    relatedIds: ['solo-leveling', 'overlord', 'dandadan'],
    cast: [
      { id: 'c-at', initials: 'AT', name: 'Atsumi Tanezaki', character: 'Frieren' },
      { id: 'c-ki', initials: 'KI', name: 'Kana Ichinose', character: 'Fern' },
      { id: 'c-ck', initials: 'CK', name: 'Chiaki Kobayashi', character: 'Stark' },
    ],
  },
  'jujutsu-kaisen': {
    id: 'jujutsu-kaisen',
    title: 'Jujutsu Kaisen',
    logoTitle: 'JUJUTSU KAISEN',
    genre: 'Supernatural',
    genres: ['Anime', 'Supernatural', 'Action'],
    categoryLabel: 'TV Show • Supernatural • Action',
    releaseYear: '2023',
    rating: 'TV-MA',
    studio: 'MAPPA',
    regionOfOrigin: 'Japan',
    badges: ['HD', 'SUB', 'DUB', 'CC'],
    synopsis:
      'After swallowing a cursed talisman to save his friends, high schooler Yuji Itadori joins Tokyo Jujutsu High to hunt cursed spirits alongside Megumi Fushiguro and Satoru Gojo.',
    artTheme: { from: '#160B29', via: '#271447', to: '#08050E', accent: '#A855F7', motif: 'eclipse' },
    seasons: [
      {
        seasonNumber: 1,
        label: 'Season 1',
        episodes: [
          {
            number: 1,
            title: 'Ryomen Sukuna',
            duration: '24m',
            description:
              'A sealed cursed object unravels at Sugisawa Third High, pulling Yuji Itadori into the hidden world of sorcerers.',
            artTheme: { from: '#160B29', via: '#271447', to: '#08050E', accent: '#A855F7', motif: 'eclipse' },
          },
        ],
      },
    ],
    relatedIds: ['solo-leveling', 'chainsaw-man', 'demon-slayer'],
    cast: [
      { id: 'c-je', initials: 'JE', name: 'Junya Enoki', character: 'Yuji Itadori' },
      { id: 'c-yn', initials: 'YN', name: 'Yuichi Nakamura', character: 'Satoru Gojo' },
    ],
  },
  'demon-slayer': {
    id: 'demon-slayer',
    title: 'Demon Slayer',
    logoTitle: 'DEMON SLAYER',
    genre: 'Action',
    genres: ['Anime', 'Action', 'Historical'],
    categoryLabel: 'TV Show • Anime • Action',
    releaseYear: '2024',
    rating: 'TV-MA',
    studio: 'ufotable',
    regionOfOrigin: 'Japan',
    badges: ['HD', 'SUB', 'DUB', 'CC'],
    synopsis:
      'Set in Taisho-era Japan, kindhearted Tanjiro Kamado sets out as a demon slayer to avenge his family and restore his younger sister Nezuko’s humanity.',
    artTheme: { from: '#081E24', via: '#113A44', to: '#040B0D', accent: '#38BDF8', motif: 'blades' },
    seasons: [
      {
        seasonNumber: 1,
        label: 'Season 1',
        episodes: [
          {
            number: 1,
            title: 'Cruelty',
            duration: '24m',
            description:
              'Returning home through snow-covered mountains, Tanjiro discovers tragedy and vows to protect his surviving sister.',
            artTheme: { from: '#081E24', via: '#113A44', to: '#040B0D', accent: '#38BDF8', motif: 'blades' },
          },
        ],
      },
    ],
    relatedIds: ['solo-leveling', 'jujutsu-kaisen', 'overlord'],
    cast: [
      { id: 'c-nh', initials: 'NH', name: 'Natsuki Hanae', character: 'Tanjiro Kamado' },
      { id: 'c-ak2', initials: 'AK', name: 'Akari Kito', character: 'Nezuko Kamado' },
    ],
  },
  'chainsaw-man': {
    id: 'chainsaw-man',
    title: 'Chainsaw Man',
    logoTitle: 'CHAINSAW MAN',
    genre: 'Thriller',
    genres: ['Anime', 'Thriller', 'Action'],
    categoryLabel: 'TV Show • Thriller • Action',
    releaseYear: '2022',
    rating: 'TV-MA',
    studio: 'MAPPA',
    regionOfOrigin: 'Japan',
    badges: ['HD', 'SUB', 'DUB', 'CC'],
    synopsis:
      'Merged with his devil companion Pochita, impoverished devil hunter Denji is recruited by Public Safety to eliminate terrifying manifestations of human fear.',
    artTheme: { from: '#260C0C', via: '#3E1515', to: '#0B0606', accent: '#EF4444', motif: 'cyber' },
    seasons: [
      {
        seasonNumber: 1,
        label: 'Season 1',
        episodes: [
          {
            number: 1,
            title: 'Dog & Chainsaw',
            duration: '25m',
            description:
              'Betrayed in an abandoned warehouse, Denji makes a final contract with Pochita and awakens as Chainsaw Man.',
            artTheme: { from: '#260C0C', via: '#3E1515', to: '#0B0606', accent: '#EF4444', motif: 'cyber' },
          },
        ],
      },
    ],
    relatedIds: ['jujutsu-kaisen', 'kaiju-no-8', 'solo-leveling'],
    cast: [
      { id: 'c-kt', initials: 'KT', name: 'Kikunosuke Toya', character: 'Denji' },
      { id: 'c-tk', initials: 'TK', name: 'Tomori Kusunoki', character: 'Makima' },
    ],
  },
  dandadan: {
    id: 'dandadan',
    title: 'DAN DA DAN',
    logoTitle: 'DAN DA DAN',
    genre: 'Sci-Fi',
    genres: ['Anime', 'Sci-Fi', 'Comedy'],
    categoryLabel: 'TV Show • Sci-Fi • Action',
    releaseYear: '2024',
    rating: 'TV-MA',
    studio: 'Science SARU',
    regionOfOrigin: 'Japan',
    badges: ['HD', 'SUB', 'DUB', 'CC'],
    synopsis:
      'When Momo, who believes in ghosts but not aliens, and Okarun, who believes in aliens but not ghosts, dare each other to investigate haunted hotspots, both prove terrifyingly real.',
    artTheme: { from: '#14172C', via: '#232952', to: '#070810', accent: '#818CF8', motif: 'prism' },
    seasons: [
      {
        seasonNumber: 1,
        label: 'Season 1',
        episodes: [
          {
            number: 1,
            title: "That's How Love Starts, Ya Know!",
            duration: '24m',
            description:
              'A high-stakes dare sends Momo and Okarun into an abandoned hospital and a cursed tunnel at midnight.',
            artTheme: { from: '#14172C', via: '#232952', to: '#070810', accent: '#818CF8', motif: 'prism' },
          },
        ],
      },
    ],
    relatedIds: ['kaiju-no-8', 'solo-leveling', 'jujutsu-kaisen'],
    cast: [
      { id: 'c-sw', initials: 'SW', name: 'Shion Wakayama', character: 'Momo Ayase' },
      { id: 'c-nh2', initials: 'NH', name: 'Natsuki Hanae', character: 'Okarun' },
    ],
  },
  'blue-lock': {
    id: 'blue-lock',
    title: 'BLUELOCK',
    logoTitle: 'BLUELOCK',
    genre: 'Sports',
    genres: ['Anime', 'Sports', 'Drama'],
    categoryLabel: 'TV Show • Sports • Drama',
    releaseYear: '2022',
    rating: 'TV-14',
    studio: '8bit',
    regionOfOrigin: 'Japan',
    badges: ['HD', 'SUB', 'DUB', 'CC'],
    synopsis:
      'Three hundred high school strikers are locked inside an intense training facility designed to forge the world’s most egoistic, unstoppable forward for Japan’s national team.',
    artTheme: { from: '#061529', via: '#0C2852', to: '#030810', accent: '#0A84FF', motif: 'prism' },
    seasons: [
      {
        seasonNumber: 1,
        label: 'Season 1',
        episodes: [
          {
            number: 1,
            title: 'Dream',
            duration: '24m',
            description:
              'After a heartbreaking regional loss, Yoichi Isagi receives an invitation to the secretive Blue Lock project.',
            artTheme: { from: '#061529', via: '#0C2852', to: '#030810', accent: '#0A84FF', motif: 'prism' },
          },
        ],
      },
    ],
    relatedIds: ['solo-leveling', 'kaiju-no-8', 'jujutsu-kaisen'],
    cast: [
      { id: 'c-ku', initials: 'KU', name: 'Kazuki Ura', character: 'Yoichi Isagi' },
      { id: 'c-tk2', initials: 'TK', name: 'Tasuku Kaito', character: 'Meguru Bachira' },
    ],
  },
};

export const ALL_ANIME_LIST: AnimeEntry[] = Object.values(ANIME_CATALOG);
