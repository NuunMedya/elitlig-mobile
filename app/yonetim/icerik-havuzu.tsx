/** Eski adres: İçerik havuzu artık Araçlar'da. Parametreler korunur. */

import { Redirect, useLocalSearchParams } from "expo-router";
import React from "react";

export default function ContentPoolRedirect() {
  const params = useLocalSearchParams();
  return <Redirect href={{ pathname: "/yonetim/araclar/icerik-havuzu", params } as never} />;
}
