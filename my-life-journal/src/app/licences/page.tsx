import { PlainPage } from "@/components/plain-page";
import { LicenceList } from "@/components/licence-list";
export const metadata = { title: "Bible translations and licences" };
export default function Licences() {
  return <PlainPage title="Bible translations and licences">
    <p>Scripture is shown only from texts in the public domain, or through a connection the publisher has authorized. A translation without that permission is listed but cannot be opened.</p>
    <LicenceList />
    <h2>Sources</h2>
    <p>The King James Version, American Standard Version, World English Bible and Berean Standard Bible files come from open collections of public-domain texts. World English Bible is a trademark of eBible.org.</p>
    <h2>Fonts</h2><p>Figtree and Literata are used under the SIL Open Font License.</p>
  </PlainPage>;
}
