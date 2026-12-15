"use client";

import { useState } from "react";
import { PasswordForm } from "@/components/settings/password-form";
import { SessionList } from "@/components/settings/session-list";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** Parola değişince oturum listesi yeniden yüklenir (diğer oturumlar kapanmış olabilir). */
export function SecuritySettings() {
  const [reloadKey, setReloadKey] = useState(0);
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Parola</CardTitle>
          <CardDescription>Hesabınızı korumak için güçlü ve başka yerde kullanmadığınız bir parola seçin.</CardDescription>
        </CardHeader>
        <CardContent>
          <PasswordForm onChanged={() => setReloadKey((k) => k + 1)} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Açık oturumlar</CardTitle>
          <CardDescription>Hesabınıza giriş yapılmış cihazlar. Tanımadığınız bir oturumu hemen kapatın.</CardDescription>
        </CardHeader>
        <CardContent>
          <SessionList reloadKey={reloadKey} />
        </CardContent>
      </Card>
    </>
  );
}
