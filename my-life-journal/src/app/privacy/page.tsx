import { PlainPage } from "@/components/plain-page";
export const metadata = { title: "Privacy" };
export default function Privacy() {
  return <PlainPage title="Privacy">
    <p>Your journal is between you and God. This page explains, in plain words, what the app keeps and who can see it.</p>
    <h2>What is kept</h2>
    <ul><li>Your e-mail address and login, your name and picture if you add them, and your settings.</li><li>What you write and draw: devotionals, notes, prayers, gratitude, reflections, highlights, bookmarks, verses, reading progress and attachments.</li></ul>
    <h2>Who can see it</h2>
    <p>Only you, through your account. The database checks this on every request, and nothing you write is public or shared with other users. The app’s owner cannot open your writing in the app’s admin area. As with most online services, whoever runs the database has technical access to it, and your writing is not end-to-end encrypted.</p>
    <h2>On your device</h2>
    <p>A copy is kept in this browser so you can write without internet. Anyone who can unlock and use your device can read it. Signing out removes it.</p>
    <h2>My Faith Companion</h2>
    <p>This is optional and off until you turn it on. Your question, that conversation, and the passage you choose are sent to Anthropic, which provides the AI and may keep them for up to 30 days. Your journal, prayers and notes are never sent. Conversations are saved to your account only if you switch that on.</p>
    <h2>Bible translations</h2>
    <p>The public-domain translations are part of the app. When you read a licensed translation, our server asks the publisher’s service for the chapter. API.Bible also asks apps to report that a passage was displayed, which your browser does with a random number that is not linked to your name or account.</p>
    <h2>Reminders</h2>
    <p>If you turn on reminders, your browser’s notification service delivers them. The message never includes anything you wrote.</p>
    <h2>Your choices</h2>
    <p>In Profile you can export everything as a file or a PDF, and delete your account. Deleting removes your writing, attachments and login from the live database at once. Backups made by the hosting provider expire on their own schedule.</p>
    <p>There are no advertisements and no tracking in this app.</p>
  </PlainPage>;
}
