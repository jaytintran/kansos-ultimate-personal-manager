import React from 'react';
import {
  Activity,
  AlarmClock,
  Apple,
  Archive,
  Atom,
  Award,
  Ban,
  Bath,
  BedDouble,
  BellOff,
  BicepsFlexed,
  Bike,
  BookMarked,
  BookOpen,
  Bookmark,
  Brain,
  BrickWallFire,
  Briefcase,
  Brush,
  Calculator,
  Calendar,
  CalendarCheck,
  Camera,
  Cat,
  CheckCircle2,
  Circle,
  CircleOff,
  ClipboardCheck,
  Clock,
  CloudMoon,
  Code,
  Coffee,
  Coins,
  Compass,
  CookingPot,
  Cpu,
  CreditCard,
  Database,
  Dog,
  Droplets,
  Dumbbell,
  Eye,
  Feather,
  FileText,
  Film,
  Flag,
  Flame,
  FlaskConical,
  Flower2,
  Folder,
  FolderKanban,
  FolderOpen,
  Footprints,
  Gamepad2,
  GlassWater,
  Globe,
  GraduationCap,
  Guitar,
  HandFist,
  Headphones,
  Headset,
  Heart,
  HeartPulse,
  Home,
  Hourglass,
  Inbox,
  Keyboard,
  Landmark,
  Languages,
  Layers,
  Leaf,
  Library,
  Lightbulb,
  ListChecks,
  Mail,
  MapPin,
  Medal,
  Megaphone,
  MessageSquareText,
  Mic,
  MonitorOff,
  Moon,
  Mountain,
  Music,
  Notebook,
  NotebookPen,
  Paintbrush,
  Palette,
  PenLine,
  PersonStanding,
  PhoneCall,
  PhoneOff,
  Piano,
  PiggyBank,
  Pill,
  Plane,
  Puzzle,
  Quote,
  Radio,
  Receipt,
  Repeat,
  Salad,
  Scale,
  Scissors,
  ShieldCheck,
  Shirt,
  Smile,
  Sparkle,
  Sparkles,
  SprayCan,
  Sprout,
  Star,
  Stethoscope,
  StretchHorizontal,
  Sun,
  SunMedium,
  Sunrise,
  Sunset,
  Swords,
  Tag,
  Target,
  Terminal,
  Timer,
  Trees,
  TrendingUp,
  Trophy,
  Tv,
  Umbrella,
  Users,
  Utensils,
  Volume2,
  Wallet,
  Waves,
  Wind,
  Wrench,
  Zap,
  BoxingGlove,
  SportShoe,
  BowlChopsticks
} from 'lucide-react';
import { EntryType } from '../types';
import { UNIFIED_COLOR_SWATCHES } from '../utils/color';

export type IconComponent = React.ComponentType<{
  className?: string;
  style?: React.CSSProperties;
}>;

export const ICON_MAP: Record<string, IconComponent> = {
  // Knowledge, writing & books
  BookOpen,
  BookMarked,
  NotebookPen,
  Notebook,
  FileText,
  PenLine,
  Bookmark,
  Library,
  GraduationCap,
  Languages,
  Quote,
  Lightbulb,
  Sparkles,
  Feather,
  // Work, projects & productivity
  Folder,
  FolderKanban,
  FolderOpen,
  Briefcase,
  ListChecks,
  ClipboardCheck,
  Target,
  Calendar,
  CalendarCheck,
  Clock,
  Timer,
  AlarmClock,
  Repeat,
  Layers,
  Inbox,
  Archive,
  Landmark,
  Mail,
  PhoneCall,
  Users,
  // Media, audio & video
  Music,
  Headphones,
  Headset,
  Guitar,
  Piano,
  Film,
  Camera,
  Mic,
  Megaphone,
  Radio,
  Tv,
  Palette,
  Brush,
  Paintbrush,
  Scissors,
  Volume2,
  Gamepad2,
  Puzzle,
  // Science, code & finance
  Code,
  Terminal,
  Keyboard,
  Cpu,
  Atom,
  FlaskConical,
  Database,
  Wallet,
  Coins,
  PiggyBank,
  CreditCard,
  Receipt,
  TrendingUp,
  Calculator,
  // Lifestyle, health & nature
  Heart,
  HeartPulse,
  Stethoscope,
  Dumbbell,
  BicepsFlexed,
  BoxingGlove,
  SportShoe,
  HandFist,
  Bike,
  Waves,
  PersonStanding,
  StretchHorizontal,
  Swords,
  Flame,
  BrickWallFire,
  Zap,
  Leaf,
  Trees,
  Flower2,
  Sprout,
  BowlChopsticks,
  Utensils,
  CookingPot,
  Salad,
  Apple,
  GlassWater,
  Pill,
  Scale,
  Bath,
  BedDouble,
  Sun,
  SunMedium,
  Sunrise,
  Sunset,
  Moon,
  CloudMoon,
  Coffee,
  Droplets,
  Brain,
  Eye,
  Smile,
  Wind,
  Footprints,
  Activity,
  Ban,
  CircleOff,
  MonitorOff,
  PhoneOff,
  BellOff,
  ShieldCheck,
  // Travel, home, places & symbols
  Compass,
  Globe,
  MapPin,
  Plane,
  Home,
  Sparkle,
  SprayCan,
  Shirt,
  Wrench,
  Dog,
  Cat,
  Umbrella,
  Mountain,
  Star,
  Award,
  Medal,
  Trophy,
  Flag,
  Tag,
};

export type IconCategoryId =
  | 'knowledge'
  | 'work'
  | 'media'
  | 'science'
  | 'lifestyle'
  | 'travel';

export interface IconCategoryMeta {
  id: IconCategoryId;
  label: string;
  shortLabel: string;
}

export const ICON_CATEGORIES: IconCategoryMeta[] = [
  { id: 'knowledge', label: 'Knowledge, writing & books', shortLabel: 'Knowledge' },
  { id: 'work', label: 'Work, projects & productivity', shortLabel: 'Work' },
  { id: 'media', label: 'Media, audio & creative', shortLabel: 'Creative' },
  { id: 'science', label: 'Science, code & finance', shortLabel: 'Code & Finance' },
  { id: 'lifestyle', label: 'Health, fitness & mindfulness', shortLabel: 'Health & Mind' },
  { id: 'travel', label: 'Home, travel & symbols', shortLabel: 'Home & Symbols' },
];

export interface SharedIconItem {
  key: string;
  label: string;
  category: IconCategoryId;
  keywords: string[];
}

export const SHARED_ICON_CATALOG: SharedIconItem[] = [
  // 1. Knowledge, writing & books
  { key: 'BookOpen', label: 'Book', category: 'knowledge', keywords: ['read', 'reading', 'literature', 'study'] },
  { key: 'BookMarked', label: 'Bookmark Book', category: 'knowledge', keywords: ['reading', 'chapter', 'novel', 'library'] },
  { key: 'NotebookPen', label: 'Notebook', category: 'knowledge', keywords: ['journal', 'diary', 'notes', 'write'] },
  { key: 'Notebook', label: 'Journal', category: 'knowledge', keywords: ['diary', 'log', 'reflection', 'gratitude'] },
  { key: 'FileText', label: 'Page', category: 'knowledge', keywords: ['document', 'doc', 'paper', 'article', 'note'] },
  { key: 'PenLine', label: 'Writing', category: 'knowledge', keywords: ['draft', 'essay', 'author', 'edit', 'pen'] },
  { key: 'Feather', label: 'Poetry', category: 'knowledge', keywords: ['write', 'calm', 'quill', 'creative'] },
  { key: 'Bookmark', label: 'Bookmark', category: 'knowledge', keywords: ['save', 'reference', 'marked'] },
  { key: 'Library', label: 'Library', category: 'knowledge', keywords: ['bookshelf', 'archive', 'collection', 'knowledge'] },
  { key: 'Landmark', label: 'Collection', category: 'knowledge', keywords: ['collection', 'archive', 'library', 'curated', 'museum'] },
  { key: 'GraduationCap', label: 'Study', category: 'knowledge', keywords: ['course', 'learn', 'school', 'degree', 'academic'] },
  { key: 'Languages', label: 'Languages', category: 'knowledge', keywords: ['vocab', 'translate', 'practice', 'anki', 'study'] },
  { key: 'Quote', label: 'Quote', category: 'knowledge', keywords: ['excerpt', 'citation', 'passage', 'highlight'] },
  { key: 'Lightbulb', label: 'Idea', category: 'knowledge', keywords: ['insight', 'brainstorm', 'concept', 'creative'] },
  { key: 'Sparkles', label: 'Inspiration', category: 'knowledge', keywords: ['magic', 'highlight', 'featured', 'polish'] },

  // 2. Work, projects & productivity
  { key: 'Folder', label: 'Folder', category: 'work', keywords: ['directory', 'group', 'collection', 'shelf'] },
  { key: 'FolderOpen', label: 'Open Folder', category: 'work', keywords: ['directory', 'files', 'workspace', 'browse'] },
  { key: 'FolderKanban', label: 'Project', category: 'work', keywords: ['kanban', 'board', 'sprint', 'roadmap'] },
  { key: 'Briefcase', label: 'Work', category: 'work', keywords: ['career', 'office', 'business', 'job'] },
  { key: 'ListChecks', label: 'Checklist', category: 'work', keywords: ['tasks', 'todo', 'done', 'checklist'] },
  { key: 'ClipboardCheck', label: 'Review', category: 'work', keywords: ['audit', 'check', 'plan', 'daily'] },
  { key: 'Target', label: 'Goal', category: 'work', keywords: ['focus', 'objective', 'okr', 'aim'] },
  { key: 'Calendar', label: 'Schedule', category: 'work', keywords: ['date', 'event', 'plan', 'month'] },
  { key: 'CalendarCheck', label: 'Check-In', category: 'work', keywords: ['daily', 'review', 'complete', 'habit'] },
  { key: 'Clock', label: 'Time', category: 'work', keywords: ['timer', 'hours', 'routine', 'deadline'] },
  { key: 'Timer', label: 'Timer', category: 'work', keywords: ['pomodoro', 'stopwatch', 'sprint', 'focus'] },
  { key: 'AlarmClock', label: 'Wake Up', category: 'work', keywords: ['morning', 'alarm', 'early', 'sleep'] },
  { key: 'Repeat', label: 'Routine', category: 'work', keywords: ['habit', 'cycle', 'recurring', 'repeat'] },
  { key: 'Layers', label: 'Stack', category: 'work', keywords: ['layers', 'queue', 'bundle', 'topics'] },
  { key: 'Inbox', label: 'Inbox Zero', category: 'work', keywords: ['capture', 'triage', 'incoming', 'email'] },
  { key: 'Mail', label: 'Email', category: 'work', keywords: ['messages', 'inbox', 'reach out', 'reply'] },
  { key: 'PhoneCall', label: 'Call', category: 'work', keywords: ['family', 'friend', 'connect', 'call'] },
  { key: 'Users', label: 'Social', category: 'work', keywords: ['friends', 'community', 'network', 'people'] },
  { key: 'Archive', label: 'Archive', category: 'work', keywords: ['box', 'storage', 'vault', 'history'] },

  // 3. Media, audio & creative
  { key: 'Music', label: 'Music', category: 'media', keywords: ['song', 'melody', 'playlist', 'soundtrack'] },
  { key: 'Guitar', label: 'Guitar', category: 'media', keywords: ['practice', 'instrument', 'music', 'chord'] },
  { key: 'Piano', label: 'Piano', category: 'media', keywords: ['keys', 'practice', 'instrument', 'music'] },
  { key: 'Headphones', label: 'Audio', category: 'media', keywords: ['listen', 'ambient', 'audiobook', 'focus'] },
  { key: 'Headset', label: 'Speaking', category: 'media', keywords: ['meeting', 'voice', 'language', 'podcast'] },
  { key: 'Film', label: 'Film', category: 'media', keywords: ['movie', 'cinema', 'video', 'watch'] },
  { key: 'Camera', label: 'Photo', category: 'media', keywords: ['photography', 'visual', 'image', 'snapshot'] },
  { key: 'Mic', label: 'Podcast', category: 'media', keywords: ['voice', 'record', 'speech', 'audio'] },
  { key: 'Megaphone', label: 'Publish', category: 'media', keywords: ['share', 'post', 'announce', 'social'] },
  { key: 'Radio', label: 'Broadcast', category: 'media', keywords: ['frequency', 'stream', 'station', 'waves'] },
  { key: 'Tv', label: 'Stream', category: 'media', keywords: ['video', 'youtube', 'channel', 'screen'] },
  { key: 'Palette', label: 'Design', category: 'media', keywords: ['art', 'color', 'creative', 'studio'] },
  { key: 'Brush', label: 'Paint', category: 'media', keywords: ['draw', 'sketch', 'art', 'creative'] },
  { key: 'Paintbrush', label: 'Art', category: 'media', keywords: ['illustration', 'creative', 'craft', 'hobby'] },
  { key: 'Scissors', label: 'Craft', category: 'media', keywords: ['diy', 'cut', 'make', 'create'] },
  { key: 'Volume2', label: 'Sound', category: 'media', keywords: ['speaker', 'volume', 'subliminal', 'tone'] },
  { key: 'Gamepad2', label: 'Games', category: 'media', keywords: ['play', 'gaming', 'hobby', 'fun'] },
  { key: 'Puzzle', label: 'Puzzle', category: 'media', keywords: ['chess', 'brain', 'logic', 'game'] },

  // 4. Science, code & finance
  { key: 'Code', label: 'Code', category: 'science', keywords: ['programming', 'dev', 'software', 'snippet'] },
  { key: 'Terminal', label: 'Terminal', category: 'science', keywords: ['cli', 'shell', 'command', 'engineering'] },
  { key: 'Keyboard', label: 'Typing', category: 'science', keywords: ['write', 'practice', 'speed', 'computer'] },
  { key: 'Cpu', label: 'Tech', category: 'science', keywords: ['hardware', 'ai', 'system', 'compute'] },
  { key: 'Atom', label: 'Science', category: 'science', keywords: ['physics', 'chemistry', 'research', 'theory'] },
  { key: 'FlaskConical', label: 'Experiment', category: 'science', keywords: ['lab', 'test', 'trial', 'hypothesis'] },
  { key: 'Database', label: 'Data', category: 'science', keywords: ['storage', 'sql', 'records', 'knowledgebase'] },
  { key: 'Wallet', label: 'Finance', category: 'science', keywords: ['money', 'budget', 'spending', 'expenses'] },
  { key: 'PiggyBank', label: 'Save Money', category: 'science', keywords: ['savings', 'budget', 'invest', 'no spend'] },
  { key: 'Coins', label: 'Wealth', category: 'science', keywords: ['savings', 'income', 'investing', 'cash'] },
  { key: 'CreditCard', label: 'Expenses', category: 'science', keywords: ['track', 'spending', 'bills', 'budget'] },
  { key: 'Receipt', label: 'Budget Log', category: 'science', keywords: ['receipts', 'finance', 'ledger', 'accounting'] },
  { key: 'TrendingUp', label: 'Growth', category: 'science', keywords: ['analytics', 'chart', 'metrics', 'progress'] },
  { key: 'Calculator', label: 'Math', category: 'science', keywords: ['numbers', 'ledger', 'accounting', 'compute'] },

  // 5. Lifestyle, health & mindfulness
  { key: 'Heart', label: 'Health', category: 'lifestyle', keywords: ['wellness', 'love', 'care', 'vitality'] },
  { key: 'HeartPulse', label: 'Cardio', category: 'lifestyle', keywords: ['heart rate', 'run', 'hiit', 'fitness'] },
  { key: 'Activity', label: 'Activity', category: 'lifestyle', keywords: ['vitals', 'exercise', 'pulse', 'energy', 'movement'] },
  { key: 'Stethoscope', label: 'Checkup', category: 'lifestyle', keywords: ['medical', 'health', 'doctor', 'care'] },
  { key: 'Dumbbell', label: 'Fitness', category: 'lifestyle', keywords: ['workout', 'gym', 'strength', 'training'] },
  { key: 'BicepsFlexed', label: 'Strength', category: 'lifestyle', keywords: ['biceps', 'flexed', 'muscle', 'workout', 'gym'] },
  { key: 'BoxingGlove', label: 'Boxing', category: 'lifestyle', keywords: ['boxing', 'glove', 'box', 'workout', 'gym'] },
  { key: 'SportShoe', label: 'Running', category: 'lifestyle', keywords: ['jogging', 'running', 'shoes', 'workout', 'gym'] },
  { key: 'HandFist', label: 'Martial Arts', category: 'lifestyle', keywords: ['hand-fist', 'boxing', 'punch', 'power', 'martial'] },
  { key: 'Bike', label: 'Cycling', category: 'lifestyle', keywords: ['bike', 'bicycle', 'cardio', 'commute', 'ride'] },
  { key: 'Waves', label: 'Swimming', category: 'lifestyle', keywords: ['swim', 'pool', 'water', 'cardio'] },
  { key: 'PersonStanding', label: 'Posture', category: 'lifestyle', keywords: ['stand', 'ergonomics', 'stretch', 'yoga'] },
  { key: 'StretchHorizontal', label: 'Stretch', category: 'lifestyle', keywords: ['mobility', 'yoga', 'flexibility', 'warmup'] },
  { key: 'Swords', label: 'Challenge', category: 'lifestyle', keywords: ['discipline', 'grit', 'fencing', 'fight'] },
  { key: 'Flame', label: 'Energy', category: 'lifestyle', keywords: ['streak', 'fire', 'motivation', 'passion'] },
  { key: 'BrickWallFire', label: 'Discipline', category: 'lifestyle', keywords: ['brick-wall-fire', 'fire', 'wall', 'grit', 'streak'] },
  { key: 'Zap', label: 'Power', category: 'lifestyle', keywords: ['energy', 'boost', 'sprint', 'quick'] },
  { key: 'Leaf', label: 'Nature', category: 'lifestyle', keywords: ['green', 'calm', 'plant', 'eco'] },
  { key: 'Trees', label: 'Park Walk', category: 'lifestyle', keywords: ['forest', 'outdoors', 'walk', 'green'] },
  { key: 'Flower2', label: 'Mindfulness', category: 'lifestyle', keywords: ['lotus', 'meditate', 'calm', 'yoga'] },
  { key: 'Sprout', label: 'Grow', category: 'lifestyle', keywords: ['plant', 'water plants', 'growth', 'seed'] },
  { key: 'BowlChopsticks', label: 'Eating', category: 'lifestyle', keywords: ['eat', 'diet', 'health', 'food'] },
  { key: 'Utensils', label: 'Meal Prep', category: 'lifestyle', keywords: ['food', 'diet', 'lunch', 'dinner'] },
  { key: 'CookingPot', label: 'Cooking', category: 'lifestyle', keywords: ['cook', 'home meal', 'recipe', 'kitchen'] },
  { key: 'Salad', label: 'Healthy Food', category: 'lifestyle', keywords: ['veggies', 'diet', 'greens', 'nutrition'] },
  { key: 'Apple', label: 'Fruit', category: 'lifestyle', keywords: ['snack', 'healthy', 'diet', 'nutrition'] },
  { key: 'GlassWater', label: 'Drink Water', category: 'lifestyle', keywords: ['hydrate', 'water', 'glass', 'health'] },
  { key: 'Droplets', label: 'Hydration', category: 'lifestyle', keywords: ['water', 'flow', 'rain', 'clean'] },
  { key: 'Pill', label: 'Supplements', category: 'lifestyle', keywords: ['vitamins', 'medicine', 'meds', 'daily'] },
  { key: 'Scale', label: 'Weight', category: 'lifestyle', keywords: ['weigh in', 'body', 'fitness', 'track'] },
  { key: 'Bath', label: 'Skincare / Bath', category: 'lifestyle', keywords: ['shower', 'cold plunge', 'hygiene', 'relax'] },
  { key: 'BedDouble', label: 'Sleep', category: 'lifestyle', keywords: ['rest', 'bedtime', 'nap', 'night'] },
  { key: 'Sun', label: 'Morning', category: 'lifestyle', keywords: ['day', 'light', 'energy', 'sunlight'] },
  { key: 'SunMedium', label: 'Sunlight', category: 'lifestyle', keywords: ['outside', 'daylight', 'vitamin d', 'morning'] },
  { key: 'Sunrise', label: 'Early Rise', category: 'lifestyle', keywords: ['dawn', 'morning routine', 'wake'] },
  { key: 'Sunset', label: 'Wind Down', category: 'lifestyle', keywords: ['evening', 'routine', 'dusk', 'calm'] },
  { key: 'Moon', label: 'Night', category: 'lifestyle', keywords: ['sleep', 'evening', 'rest', 'calm'] },
  { key: 'CloudMoon', label: 'Deep Sleep', category: 'lifestyle', keywords: ['night', 'rest', 'dream', 'bedtime'] },
  { key: 'Coffee', label: 'Coffee', category: 'lifestyle', keywords: ['break', 'cafe', 'morning', 'ritual'] },
  { key: 'Brain', label: 'Mind', category: 'lifestyle', keywords: ['psychology', 'memory', 'meditation', 'cognition'] },
  { key: 'Wind', label: 'Breathing', category: 'lifestyle', keywords: ['breathwork', 'meditate', 'calm', 'air'] },
  { key: 'Eye', label: 'Screen Break', category: 'lifestyle', keywords: ['vision', 'focus', 'observe', 'rest eyes'] },
  { key: 'Smile', label: 'Gratitude', category: 'lifestyle', keywords: ['mood', 'happy', 'kindness', 'positive'] },
  { key: 'Footprints', label: 'Walk', category: 'lifestyle', keywords: ['steps', 'run', 'journey', 'habit'] },
  { key: 'Ban', label: 'Abstain', category: 'lifestyle', keywords: ['quit', 'no sugar', 'no alcohol', 'avoid', 'stop'] },
  { key: 'CircleOff', label: 'Zero Habit', category: 'lifestyle', keywords: ['avoid', 'quit', 'detox', 'limit'] },
  { key: 'MonitorOff', label: 'No Screen', category: 'lifestyle', keywords: ['digital detox', 'bedtime', 'offline', 'focus'] },
  { key: 'PhoneOff', label: 'No Phone', category: 'lifestyle', keywords: ['unplug', 'focus', 'detox', 'offline'] },
  { key: 'BellOff', label: 'Do Not Disturb', category: 'lifestyle', keywords: ['quiet', 'focus', 'notifications', 'deep work'] },
  { key: 'ShieldCheck', label: 'Self Care', category: 'lifestyle', keywords: ['protect', 'boundaries', 'streak', 'safe'] },

  // 6. Travel, home, places & symbols
  { key: 'Compass', label: 'Explore', category: 'travel', keywords: ['direction', 'adventure', 'discover', 'map'] },
  { key: 'Globe', label: 'World', category: 'travel', keywords: ['earth', 'language', 'culture', 'international'] },
  { key: 'MapPin', label: 'Place', category: 'travel', keywords: ['location', 'city', 'spot', 'pin'] },
  { key: 'Plane', label: 'Travel', category: 'travel', keywords: ['flight', 'trip', 'vacation', 'journey'] },
  { key: 'Home', label: 'Home', category: 'travel', keywords: ['house', 'family', 'personal', 'living'] },
  { key: 'Sparkle', label: 'Tidy', category: 'travel', keywords: ['clean', 'sparkle', 'declutter', 'chores'] },
  { key: 'SprayCan', label: 'Clean', category: 'travel', keywords: ['chores', 'kitchen', 'house', 'wipe'] },
  { key: 'Shirt', label: 'Laundry', category: 'travel', keywords: ['clothes', 'fold', 'wash', 'chores'] },
  { key: 'Wrench', label: 'Fix / Maintain', category: 'travel', keywords: ['maintenance', 'repair', 'diy', 'home'] },
  { key: 'Dog', label: 'Walk Dog', category: 'travel', keywords: ['pet', 'dog', 'feed', 'care'] },
  { key: 'Cat', label: 'Pet Care', category: 'travel', keywords: ['cat', 'pet', 'feed', 'care'] },
  { key: 'Umbrella', label: 'Prepared', category: 'travel', keywords: ['weather', 'backup', 'rain', 'safe'] },
  { key: 'Mountain', label: 'Outdoors', category: 'travel', keywords: ['hike', 'peak', 'summit', 'nature'] },
  { key: 'Star', label: 'Star', category: 'travel', keywords: ['favorite', 'top', 'essential', 'rated'] },
  { key: 'Award', label: 'Achievement', category: 'travel', keywords: ['medal', 'trophy', 'win', 'milestone'] },
  { key: 'Medal', label: 'Medal', category: 'travel', keywords: ['win', 'record', 'streak', 'reward'] },
  { key: 'Trophy', label: 'Trophy', category: 'travel', keywords: ['goal', 'champion', 'win', 'milestone'] },
  { key: 'Flag', label: 'Milestone', category: 'travel', keywords: ['marker', 'important', 'priority', 'checkpoint'] },
  { key: 'Tag', label: 'Topic', category: 'travel', keywords: ['label', 'theme', 'category', 'tag'] },
];

export const SHARED_ICON_KEYS: string[] = SHARED_ICON_CATALOG.map((item) => item.key);

export const HABIT_ICON_KEYS = [
  'BookOpen',
  'Dumbbell',
  'PenLine',
  'GlassWater',
  'Droplets',
  'BedDouble',
  'Moon',
  'Flame',
  'Heart',
  'Coffee',
  'Code',
  'Footprints',
  'Brain',
  'Flower2',
  'Leaf',
  'Sun',
  'Music',
  'Activity',
  'Target',
  'StretchHorizontal',
];

export const LIST_ICON_KEYS = [
  'BookOpen',
  'Film',
  'GraduationCap',
  'FolderKanban',
  'ListChecks',
  'Bookmark',
  'Compass',
  'Star',
  'Music',
  'Archive',
  'Code',
  'Coffee',
];

export const HABIT_COLOR_SWATCHES = UNIFIED_COLOR_SWATCHES;

const LOWER_ICON_MAP: Record<string, IconComponent> = Object.fromEntries(
  Object.entries(ICON_MAP).map(([k, v]) => [k.toLowerCase(), v])
);

const LEGACY_EMOJI_TO_ICON: Record<string, string> = {
  '📚': 'BookOpen',
  '🌿': 'Leaf',
  '✍️': 'PenLine',
  '📓': 'NotebookPen',
  '📝': 'FileText',
};

export function resolveIconKey(raw?: string | null, fallback = 'FileText'): string {
  if (!raw || !raw.trim()) return fallback;
  const trimmed = raw.trim();
  if (ICON_MAP[trimmed]) return trimmed;
  const lowerMatch = Object.keys(ICON_MAP).find(
    (k) => k.toLowerCase() === trimmed.toLowerCase()
  );
  if (lowerMatch) return lowerMatch;
  if (LEGACY_EMOJI_TO_ICON[trimmed]) return LEGACY_EMOJI_TO_ICON[trimmed];
  return trimmed;
}

export function isLucideIconKey(name?: string | null): boolean {
  if (!name || !name.trim()) return false;
  const trimmed = name.trim();
  return Boolean(ICON_MAP[trimmed] || LOWER_ICON_MAP[trimmed.toLowerCase()]);
}

export const DynamicIcon: React.FC<{
  name: string;
  className?: string;
  style?: React.CSSProperties;
}> = ({ name, className = 'w-4 h-4', style }) => {
  const mapped = LEGACY_EMOJI_TO_ICON[name] || name;
  const Icon = ICON_MAP[mapped] || LOWER_ICON_MAP[mapped.toLowerCase()] || Target;
  return <Icon className={className} style={style} />;
};

export const NotePageIcon: React.FC<{
  icon?: string | null;
  className?: string;
  style?: React.CSSProperties;
  fallback?: string;
}> = ({ icon, className = 'w-4 h-4', style, fallback = 'FileText' }) => {
  const resolved = resolveIconKey(icon, fallback);
  if (isLucideIconKey(resolved)) {
    return <DynamicIcon name={resolved} className={className} style={style} />;
  }
  // Graceful fallback if a legacy note holds an unmapped emoji
  return (
    <span
      className={`inline-flex items-center justify-center leading-none select-none ${className}`}
      style={style}
      aria-hidden="true"
    >
      {resolved}
    </span>
  );
};

export const HabitIcon = DynamicIcon;
export const ListIcon = DynamicIcon;

export const ENTRY_TYPE_META: Record<
  EntryType,
  {
    label: string;
    shortLabel: string;
    placeholder: string;
  }
> = {
  log: {
    label: 'Log',
    shortLabel: 'Log',
    placeholder: 'Log what is happening right now... (try "at 2:30pm")',
  },
  task: {
    label: 'Task',
    shortLabel: 'Task',
    placeholder: 'Add a task... (try "Draft release notes at 4pm")',
  },
  event: {
    label: 'Event',
    shortLabel: 'Event',
    placeholder: 'Schedule an event... (try "Design review from 3pm to 4pm")',
  },
  note: {
    label: 'Note',
    shortLabel: 'Note',
    placeholder: 'Capture a note... (shows up in Notes view too)',
  },
  timeblock: {
    label: 'Timeblock',
    shortLabel: 'Block',
    placeholder: 'Block focused time... (try "Deep work from 9am to 11am")',
  },
};

export const EntryTypeIcon: React.FC<{
  type: EntryType;
  completed?: boolean;
  className?: string;
  style?: React.CSSProperties;
}> = ({ type, completed = false, className = 'w-4 h-4', style }) => {
  switch (type) {
    case 'task':
      return completed ? (
        <CheckCircle2 className={className} style={style} />
      ) : (
        <Circle className={className} style={style} />
      );
    case 'event':
      return <Calendar className={className} style={style} />;
    case 'note':
      return <FileText className={className} style={style} />;
    case 'timeblock':
      return <Hourglass className={className} style={style} />;
    case 'log':
    default:
      return <MessageSquareText className={className} style={style} />;
  }
};

export const ClockMiniIcon = Clock;
