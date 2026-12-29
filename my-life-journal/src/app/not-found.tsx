import { PlainPage } from "@/components/plain-page";
import Link from "next/link";
export default function NotFound() { return <PlainPage title="This page does not exist"><p><Link href="/">Go to my journal</Link></p></PlainPage>; }
