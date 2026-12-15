import type { Metadata } from "next";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/feedback/form-skeleton";
import { AvatarUploader } from "@/components/settings/avatar-uploader";
import { ProfileForm } from "@/components/settings/profile-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePageSession } from "@/lib/tenant/page";
import { getProfile } from "@/services/user.service";

export const metadata: Metadata = { title: "Profil ayarları" };

export default function ProfileSettingsPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Profil</CardTitle>
        <CardDescription>Ekip arkadaşlarınızın göreceği temel bilgileriniz.</CardDescription>
      </CardHeader>
      <CardContent>
        <Suspense fallback={<FormSkeleton />}>
          <ProfileSection />
        </Suspense>
      </CardContent>
    </Card>
  );
}

async function ProfileSection() {
  const session = await requirePageSession();
  const profile = await getProfile(session.user.id);
  return (
    <div className="grid gap-6">
      <AvatarUploader name={profile.name} image={profile.image} />
      <ProfileForm name={profile.name} jobTitle={profile.jobTitle} email={profile.email} />
    </div>
  );
}
