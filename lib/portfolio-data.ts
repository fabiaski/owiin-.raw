import heroWeddingEditorial from '@/src/assets/images/hero_wedding_editorial_1796528553552.jpg';
import weddingCeremonyMoment from '@/src/assets/images/wedding_ceremony_moment_1796528553933.jpg';
import portraitCrimsonStudio from '@/src/assets/images/portrait_crimson_studio_1796528554369.jpg';
import portraitStreetMonochrome from '@/src/assets/images/portrait_street_monochrome_1796528554286.jpg';
import eventConcertStage from '@/src/assets/images/event_concert_stage_1796528554279.jpg';
import photographerAboutPortrait from '@/src/assets/images/photographer_about_portrait_1796528555476.jpg';
import type { PortfolioPhoto } from '@/types/platform';

export const STUDIO_PORTRAIT_IMAGE = photographerAboutPortrait.src;
export const HERO_FEATURED_IMAGE = heroWeddingEditorial.src;

export const DEFAULT_PORTFOLIO_PHOTOS: PortfolioPhoto[] = [
  {
    id: 'boda-arcos-crepúsculo',
    titleEs: 'Bajo los Arcos al Crepúsculo',
    titleEn: 'Beneath the Twilight Arches',
    category: 'bodas',
    location: 'Bogotá, Colombia',
    year: '2026',
    cameraSpec: '35mm · f/1.4 · 1/250s · ISO 800',
    imageUrl: heroWeddingEditorial.src,
    aspectRatio: '16:9',
    featured: true,
    sortOrder: 1,
  },
  {
    id: 'boda-brindis-velas',
    titleEs: 'Risas entre Velas y Vino',
    titleEn: 'Laughter Among Candlelight & Wine',
    category: 'bodas',
    location: 'Cartagena de Indias',
    year: '2026',
    cameraSpec: '50mm · f/1.8 · 1/160s · ISO 1600',
    imageUrl: weddingCeremonyMoment.src,
    aspectRatio: '4:3',
    featured: true,
    sortOrder: 2,
  },
  {
    id: 'retrato-terciopelo-vino',
    titleEs: 'Estudio en Terciopelo Vino',
    titleEn: 'Crimson Velvet Study',
    category: 'retratos',
    location: 'Estudio owiin.raw',
    year: '2026',
    cameraSpec: '85mm · f/2.0 · 1/320s · ISO 400',
    imageUrl: portraitCrimsonStudio.src,
    aspectRatio: '3:4',
    featured: true,
    sortOrder: 3,
  },
  {
    id: 'retrato-calle-neon',
    titleEs: 'Reflejo Urbano al Anochecer',
    titleEn: 'Dusk Courtyard Reflection',
    category: 'retratos',
    location: 'Chapinero, Bogotá',
    year: '2025',
    cameraSpec: '50mm · f/1.4 · 1/125s · ISO 1250',
    imageUrl: portraitStreetMonochrome.src,
    aspectRatio: '3:4',
    featured: false,
    sortOrder: 4,
  },
  {
    id: 'evento-escenario-carmesi',
    titleEs: 'Pulso Carmesí en Vivo',
    titleEn: 'Crimson Stage Pulse',
    category: 'eventos',
    location: 'Teatro Colón, Bogotá',
    year: '2026',
    cameraSpec: '28mm · f/2.0 · 1/500s · ISO 3200',
    imageUrl: eventConcertStage.src,
    aspectRatio: '16:9',
    featured: true,
    sortOrder: 5,
  },
];

export const SAMPLE_GALLERY_ASSET_URLS = [
  {
    filename: 'OWI_0142_arcos_crepusculo.jpg',
    url: heroWeddingEditorial.src,
    width: 1920,
    height: 1080,
    exifLabel: '35mm · f/1.4 · 1/250s · ISO 800',
  },
  {
    filename: 'OWI_0218_brindis_velas.jpg',
    url: weddingCeremonyMoment.src,
    width: 1600,
    height: 1200,
    exifLabel: '50mm · f/1.8 · 1/160s · ISO 1600',
  },
  {
    filename: 'OWI_0305_estudio_vino.jpg',
    url: portraitCrimsonStudio.src,
    width: 1200,
    height: 1600,
    exifLabel: '85mm · f/2.0 · 1/320s · ISO 400',
  },
  {
    filename: 'OWI_0389_reflejo_roma.jpg',
    url: portraitStreetMonochrome.src,
    width: 1200,
    height: 1600,
    exifLabel: '50mm · f/1.4 · 1/125s · ISO 1250',
  },
  {
    filename: 'OWI_0451_escenario_carmesi.jpg',
    url: eventConcertStage.src,
    width: 1920,
    height: 1080,
    exifLabel: '28mm · f/2.0 · 1/500s · ISO 3200',
  },
];
