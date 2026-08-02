export interface AnnouncementRecord {
  id: number;
  title: string;
  raw_overview: string;
  summary: string;
  ppt_link: string | null;
  fb_link: string | null;
  channel_id: string;
  message_id: string;
  created_at: string;
}

export interface FeedbackRecord {
  id: number;
  announcement_id: number | null;
  user_id: string;
  content: string;
  created_at: string;
}

export interface DmSessionRecord {
  user_id: string;
  announcement_id: number;
  last_active: string;
}
