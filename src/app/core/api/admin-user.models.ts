import type { Page } from './admin-api.service';

export interface UserSelection {
  id: string;
  name: string;
  kind: 'technology' | 'interest';
}
export interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  githubUrl: string | null;
  timezone: string | null;
  emailVerifiedAt: string | null;
  onboardingCompletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface AdminUserListItem extends AdminUser {
  selectedTechnologies: UserSelection[];
  selectedInterests: UserSelection[];
}
// The users endpoint returns only AdminUser fields. The list component enriches each row with
// selections from the separate, paginated taxonomy relationship endpoint before rendering it.
export type UserPage = Page<AdminUserListItem>;
export interface UserTechnologyInterestSelection {
  userId: string;
  userEmail: string;
  technologyInterestId: string;
  technologyInterestName: string;
  technologyInterestKind: 'technology' | 'interest';
  createdAt: string;
}
export interface SourcePreference {
  id: string;
  sourceId: string;
  sourceName: string;
  openedCount: number;
  savedCount: number;
  usefulCount: number;
  notUsefulCount: number;
  feedbackAdjustment: number;
}
export interface UserEvent {
  id: string;
  articleId: string;
  articleTitle?: string;
  article?: { title: string };
  userId: string;
  userEmail: string;
  type?: string;
  firstOpenedAt?: string;
  savedAt?: string;
  updatedAt?: string;
}
