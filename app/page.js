import { Suspense } from "react";
import GuestView from "./GuestView";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <GuestView />
    </Suspense>
  );
}
