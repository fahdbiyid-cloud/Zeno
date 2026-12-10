export type RobotMood =
  | 'neutral'
  | 'happy'
  | 'curious'
  | 'thinking'
  | 'speaking'
  | 'listening'
  | 'surprised'
  | 'celebrating'
  | 'sleep'
  | 'singing'
  | 'reading'
  | 'researching'
  | 'playful'
  | 'excited';

export type LightColor = 'warm' | 'cool' | 'sky' | 'emerald' | 'amber' | 'red';

export interface ZenoTask {
  id: string;
  title: string;
  priority: 'normal' | 'high';
  done: boolean;
  createdAt: string;
  dueTime?: string;
}

export interface ZenoTimer {
  id: string;
  label: string;
  totalSeconds: number;
  remainingSeconds: number;
  isRunning: boolean;
  createdAt: string;
}

export interface ZenoNote {
  id: string;
  title: string;
  content: string;
  createdAt: string;
}

export interface ZenoLightState {
  active: boolean;
  color: LightColor;
  brightness: number;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface AppLaunchLink {
  appId: string;
  appName: string;
  url: string;
  query?: string;
}

export interface ZenoMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  imagePreview?: string;
  sources?: GroundingSource[];
  actions?: ZenoClientAction[];
  appLinks?: AppLaunchLink[];
  mood?: RobotMood;
}

export type ZenoClientAction =
  | { type: 'create_task'; payload: { id: string; title: string; priority: 'normal' | 'high'; dueTime?: string } }
  | { type: 'complete_task'; payload: { taskId?: string; titleQuery?: string } }
  | { type: 'delete_task'; payload: { taskId?: string; titleQuery?: string } }
  | { type: 'start_timer'; payload: { id: string; label: string; seconds: number } }
  | { type: 'cancel_timer'; payload: { timerId?: string; labelQuery?: string } }
  | { type: 'save_note'; payload: { id: string; title: string; content: string } }
  | { type: 'delete_note'; payload: { noteId?: string; titleQuery?: string } }
  | { type: 'set_screen_light'; payload: { active: boolean; color?: LightColor; brightness?: number } }
  | { type: 'set_robot_mood'; payload: { mood: RobotMood } }
  | { type: 'toggle_camera'; payload: { active: boolean } }
  | { type: 'open_app'; payload: AppLaunchLink }
  | { type: 'sing_song'; payload: { title: string; lyrics: string; melodyStyle: 'happy' | 'calm' | 'upbeat' } }
  | { type: 'read_aloud'; payload: { text: string; style?: string } }
  | { type: 'set_fullscreen_face'; payload: { active: boolean } }
  | { type: 'open_tab'; payload: { tab: 'face' | 'chat' | 'tasks' | 'tools' } };

export interface ZenoContextSnapshot {
  tasks: ZenoTask[];
  notes: ZenoNote[];
  timers: ZenoTimer[];
  light: ZenoLightState;
  cameraActive: boolean;
  location?: { latitude: number; longitude: number } | null;
}

export type VoiceOption = 'Zephyr' | 'Puck' | 'Kore' | 'Fenrir' | 'Charon';
export type ZenoDialect = 'darija' | 'ar' | 'en';
