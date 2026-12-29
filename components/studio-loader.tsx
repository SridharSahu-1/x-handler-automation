"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "./ui";

// The 3D code is large and only runs in the browser.
export const StudioLoader = dynamic(() => import("./studio").then((m) => m.Studio), { ssr: false, loading: () => <Skeleton /> });
