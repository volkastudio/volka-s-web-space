import {
  BookOpen,
  Check,
  Clock,
  Download,
  Gem,
  Headset,
  Lock,
  ShieldCheck,
  Star,
  TrendingUp,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";

import type { PageIcon } from "@/lib/sales/sales-config";

export const PRODUCT_ICONS: Record<PageIcon, LucideIcon> = {
  chart: TrendingUp,
  bolt: Zap,
  gem: Gem,
  shield: ShieldCheck,
  clock: Clock,
  book: BookOpen,
  users: Users,
  star: Star,
  check: Check,
  headset: Headset,
  lock: Lock,
  download: Download,
};

/** Names shown in the back office icon picker. */
export const PRODUCT_ICON_LABELS: Record<PageIcon, string> = {
  chart: "Courbe",
  bolt: "Éclair",
  gem: "Diamant",
  shield: "Bouclier",
  clock: "Horloge",
  book: "Livre",
  users: "Personnes",
  star: "Étoile",
  check: "Coche",
  headset: "Casque (support)",
  lock: "Cadenas",
  download: "Téléchargement",
};
