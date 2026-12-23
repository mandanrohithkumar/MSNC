"use client";

import {
  BookOpen,
  Briefcase,
  Building,
  Building2,
  Car,
  ClipboardList,
  CreditCard,
  FileSignature,
  FileText,
  Fingerprint,
  Flame,
  Globe,
  GraduationCap,
  HardHat,
  HeartHandshake,
  Home,
  IdCard,
  Landmark,
  Scale,
  ShieldCheck,
  ShoppingBasket,
  Siren,
  Sparkles,
  Sprout,
  Stethoscope,
  Users,
  Vote,
  Wheat,
  Zap,
  type LucideProps,
} from "lucide-react";

const ICONS: Record<string, React.ComponentType<LucideProps>> = {
  BookOpen,
  Briefcase,
  Building,
  Building2,
  Car,
  ClipboardList,
  CreditCard,
  FileSignature,
  FileText,
  Fingerprint,
  Flame,
  Globe,
  GraduationCap,
  HardHat,
  HeartHandshake,
  Home,
  IdCard,
  Landmark,
  Scale,
  ShieldCheck,
  ShoppingBasket,
  Siren,
  Sparkles,
  Sprout,
  Stethoscope,
  Users,
  Vote,
  Wheat,
  Zap,
};

export function DynamicIcon({
  name,
  className = "h-5 w-5",
}: {
  name: string;
  className?: string;
}) {
  const Icon = ICONS[name] ?? FileText;
  return <Icon className={className} />;
}
