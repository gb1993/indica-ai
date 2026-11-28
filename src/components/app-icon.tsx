import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Check,
  ChevronRight,
  CircleAlert,
  Clapperboard,
  Compass,
  Film,
  House,
  Info,
  LogOut,
  Maximize2,
  Menu,
  MessageCircle,
  Minimize2,
  Moon,
  Pencil,
  Plus,
  Search,
  Settings,
  Sparkles,
  Star,
  Sun,
  Trash2,
  Tv,
  UserRound,
  UsersRound,
  Video,
  Volume2,
  Volume1,
  VolumeX,
  X,
  type LucideIcon,
  type LucideProps,
} from "lucide-react";

export type AppIconName =
  | "activity"
  | "arrow-left"
  | "arrow-right"
  | "chart"
  | "check"
  | "chevron"
  | "clapper"
  | "close"
  | "discover"
  | "film"
  | "home"
  | "info"
  | "logout"
  | "maximize"
  | "menu"
  | "messages"
  | "minimize"
  | "moon"
  | "pencil"
  | "plus"
  | "search"
  | "settings"
  | "sparkles"
  | "star"
  | "sun"
  | "trash"
  | "tv"
  | "user"
  | "users"
  | "video"
  | "volume"
  | "volume-low"
  | "volume-off"
  | "warning";

const icons: Record<AppIconName, LucideIcon> = {
  activity: Activity,
  "arrow-left": ArrowLeft,
  "arrow-right": ArrowRight,
  chart: BarChart3,
  check: Check,
  chevron: ChevronRight,
  clapper: Clapperboard,
  close: X,
  discover: Compass,
  film: Film,
  home: House,
  info: Info,
  logout: LogOut,
  maximize: Maximize2,
  menu: Menu,
  messages: MessageCircle,
  minimize: Minimize2,
  moon: Moon,
  pencil: Pencil,
  plus: Plus,
  search: Search,
  settings: Settings,
  sparkles: Sparkles,
  star: Star,
  sun: Sun,
  trash: Trash2,
  tv: Tv,
  user: UserRound,
  users: UsersRound,
  video: Video,
  volume: Volume2,
  "volume-low": Volume1,
  "volume-off": VolumeX,
  warning: CircleAlert,
};

export function AppIcon({
  name,
  ...props
}: LucideProps & { name: AppIconName }) {
  const Icon = icons[name];

  return <Icon aria-hidden="true" {...props} />;
}
