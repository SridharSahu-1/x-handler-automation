import { Suspense } from "react";
import { connection } from "next/server";
import { desc } from "drizzle-orm";
import { PageTitle, Skeleton } from "@/components/ui";
import { StudioLoader } from "@/components/studio-loader";
import { db, schema } from "@/lib/db";
import { accountViews } from "@/lib/brands";
import { getSettings } from "@/lib/settings";
import { localStudio } from "@/lib/studio/store";

export default function Page() {
  return (
    <>
      <PageTitle sub="Upload a character, give it a new dress, hair and movement, then make a video for your drafts.">3D Studio</PageTitle>
      <Suspense fallback={<Skeleton />}>
        <Body />
      </Suspense>
    </>
  );
}

async function Body() {
  await connection();
  const [s, files, looks] = await Promise.all([
    getSettings(),
    db().select({ id: schema.studioFiles.id, kind: schema.studioFiles.kind, name: schema.studioFiles.name, url: schema.studioFiles.url, size: schema.studioFiles.size }).from(schema.studioFiles).orderBy(desc(schema.studioFiles.id)),
    db().select({ id: schema.studioLooks.id, name: schema.studioLooks.name, characterId: schema.studioLooks.characterId, config: schema.studioLooks.config }).from(schema.studioLooks).orderBy(desc(schema.studioLooks.updatedAt)),
  ]);
  return <StudioLoader files={files} looks={looks} local={localStudio()} accounts={accountViews(s)} />;
}
