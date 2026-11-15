import SectionTitle from "@/components/SectionTitle";
import SettingsForm from "./SettingsForm";

export const metadata = { title: "Pengaturan", robots: { index: false, follow: true } };

export default function SettingsPage() {
  return (
    <div className="mx-auto max-w-xl">
      <SectionTitle title="Pengaturan" />
      <SettingsForm />
    </div>
  );
}
