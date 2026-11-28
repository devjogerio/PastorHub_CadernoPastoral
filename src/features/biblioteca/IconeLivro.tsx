import {
  Bird,
  BookOpen,
  Cross,
  FileText,
  Flame,
  Landmark,
  Leaf,
  Library,
  Mic,
  Route,
  Scale,
  Sunrise,
  type LucideIcon,
} from 'lucide-react';

const MAP: Record<string, LucideIcon> = {
  'file-text': FileText,
  landmark: Landmark,
  cross: Cross,
  route: Route,
  leaf: Leaf,
  flame: Flame,
  library: Library,
  scale: Scale,
  bird: Bird,
  sunrise: Sunrise,
  mic: Mic,
  'book-open': BookOpen,
};

export function IconeLivro({
  icone,
  className,
}: {
  icone?: string;
  className?: string;
}) {
  const Icon = MAP[icone ?? ''] ?? BookOpen;
  return <Icon className={className} aria-hidden="true" />;
}
