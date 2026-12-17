export type EventType = 'bodas' | 'retratos' | 'eventos';

export type EventStatusCode =
  | 'draft'
  | 'published'
  | 'selecting'
  | 'selection_closed'
  | 'editing'
  | 'delivered'
  | 'finished'
  | 'archived';

export type GalleryType = 'proofing' | 'final';
export type StorageProviderType = 'firebase-storage' | 'local-asset' | 'external-url';
export type ProcessingStatusType = 'pending' | 'ready' | 'failed';
export type SelectionStatusType = 'draft' | 'submitted' | 'approved';
export type NotificationType =
  | 'gallery_shared'
  | 'selection_submitted'
  | 'new_comment'
  | 'comment_reply'
  | 'delivery_ready';

export const EVENT_STATUS_OPTIONS: Array<{
  code: EventStatusCode;
  labelEs: string;
  labelEn: string;
  sortOrder: number;
}> = [
  { code: 'draft', labelEs: 'Borrador', labelEn: 'Draft', sortOrder: 1 },
  { code: 'published', labelEs: 'Publicado', labelEn: 'Published', sortOrder: 2 },
  { code: 'selecting', labelEs: 'En selección', labelEn: 'Selecting', sortOrder: 3 },
  { code: 'selection_closed', labelEs: 'Selección cerrada', labelEn: 'Selection Closed', sortOrder: 4 },
  { code: 'editing', labelEs: 'En edición', labelEn: 'Editing', sortOrder: 5 },
  { code: 'delivered', labelEs: 'Entregado', labelEn: 'Delivered', sortOrder: 6 },
  { code: 'finished', labelEs: 'Finalizado', labelEn: 'Finished', sortOrder: 7 },
  { code: 'archived', labelEs: 'Archivado', labelEn: 'Archived', sortOrder: 8 },
];

export const ADMIN_BOOTSTRAPPED_EMAIL = 'fabiaski13@gmail.com';

export interface AdminRecord {
  id: string;
  uid: string;
  name: string;
  email: string;
  role: 'owner' | 'admin';
  createdAt?: unknown;
}

export interface ClientRecord {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  notes: string;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PhotographerRecord {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  specialty: string;
  isActive: boolean;
  linkedUid: string;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PhotographerSessionRecord {
  uid: string;
  photographerId: string;
  email: string;
  fullName: string;
  isActive: boolean;
  updatedAt?: unknown;
}

export interface EventRecord {
  id: string;
  clientId: string;
  clientEmail: string;
  adminUid: string;
  photographerId?: string;
  photographerEmail?: string;
  statusCode: EventStatusCode;
  title: string;
  slug: string;
  eventType: EventType;
  eventDate: string;
  location: string;
  maxSelections: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GalleryRecord {
  id: string;
  eventId: string;
  clientEmail: string;
  adminUid: string;
  photographerId?: string;
  photographerEmail?: string;
  title: string;
  slug: string;
  galleryType: GalleryType;
  accessCode: string;
  accessToken?: string;
  accessCodeHash?: string;
  allowSelection: boolean;
  allowDownload: boolean;
  isPublished: boolean;
  photoCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PhotoRecord {
  id: string;
  galleryId: string;
  eventId: string;
  clientEmail: string;
  adminUid: string;
  photographerEmail?: string;
  originalFilename: string;
  storageProvider: StorageProviderType;
  storageKeyOriginal: string;
  storageKeyWeb: string;
  storageKeyThumb: string;
  urlOriginal: string;
  urlWeb: string;
  urlThumb: string;
  mimeType: string;
  fileSizeBytes: number;
  width: number;
  height: number;
  exifLabel: string;
  sortOrder: number;
  processingStatus: ProcessingStatusType;
  createdAt?: unknown;
}

export interface SelectionRecord {
  id: string;
  eventId: string;
  galleryId: string;
  photoId: string;
  clientUid: string;
  clientEmail: string;
  isFavorite: boolean;
  clientNote: string;
  status: SelectionStatusType;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CommentRecord {
  id: string;
  eventId: string;
  galleryId: string;
  photoId: string;
  authorUid: string;
  clientEmail: string;
  authorName: string;
  body: string;
  isResolved: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CommentReplyRecord {
  id: string;
  commentId: string;
  eventId: string;
  galleryId: string;
  clientEmail: string;
  authorUid: string;
  authorRole: 'admin' | 'photographer' | 'client';
  authorName: string;
  body: string;
  createdAt?: unknown;
}

export interface NotificationRecord {
  id: string;
  recipientRole: 'admin' | 'photographer' | 'client';
  recipientEmail: string;
  eventId: string;
  galleryId: string;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  emailStatus: 'queued' | 'sent' | 'skipped';
  createdAt?: unknown;
}

export interface FinalDeliveryRecord {
  id: string;
  eventId: string;
  galleryId: string;
  clientEmail: string;
  adminUid: string;
  photographerEmail?: string;
  title: string;
  deliveryNotes: string;
  archiveStorageKey: string;
  archiveUrl: string;
  totalPhotos: number;
  downloadCount: number;
  deliveredAt?: unknown;
  updatedAt?: unknown;
}

export interface PortfolioPhoto {
  id: string;
  titleEs: string;
  titleEn: string;
  category: EventType;
  location: string;
  year: string;
  cameraSpec: string;
  imageUrl: string;
  aspectRatio: '16:9' | '4:3' | '3:4';
  featured: boolean;
  sortOrder: number;
}

export interface GuestGalleryRecord {
  id: string; // accessToken
  galleryId: string;
  eventId: string;
  slug: string;
  title: string;
  galleryType: GalleryType;
  allowSelection: boolean;
  allowDownload: boolean;
  isPublished: boolean;
  maxSelections: number;
  photoCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GuestPhotoRecord {
  id: string;
  accessToken: string;
  galleryId: string;
  eventId: string;
  originalFilename: string;
  urlOriginal: string;
  urlWeb: string;
  urlThumb: string;
  width: number;
  height: number;
  exifLabel: string;
  sortOrder: number;
  createdAt?: unknown;
}

export interface GuestSelectionRecord {
  id: string; // photoId
  accessToken: string;
  galleryId: string;
  eventId: string;
  photoId: string;
  originalFilename: string;
  guestName: string;
  isFavorite: boolean;
  clientNote: string;
  status: SelectionStatusType;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GuestCommentRecord {
  id: string;
  accessToken: string;
  galleryId: string;
  eventId: string;
  photoId: string;
  authorRole: 'guest' | 'admin' | 'photographer';
  authorName: string;
  body: string;
  isResolved: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}
