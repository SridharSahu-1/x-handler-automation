import { Suspense } from "react";
import { passwordLogin } from "../(dashboard)/actions";
import { requestLoginLink } from "./actions";

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-xl border border-line bg-panel p-6">
        <div className="mb-5 font-mono text-sm font-semibold">
          <span className="text-accent">$</span> x-handler
        </div>
        <Suspense>
          <LoginForm searchParams={props.searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function LoginForm({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : null;
  const next = typeof sp.next === "string" ? sp.next : "/";
  const bot = process.env.TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, "");
  return (
    <>
      {error && <p className="mb-3 text-sm text-red-500">{error === "telegram" ? "Telegram login failed. Use your configured owner account and try again." : "Wrong password."}</p>}
      {process.env.TELEGRAM_BOT_TOKEN && (
        <div className="space-y-3">
          <form action={requestLoginLink}>
            <button className="w-full rounded-lg bg-accent px-3 py-2 text-sm font-medium text-black">Send login link to Telegram</button>
          </form>
          {sp.link === "sent" && <p role="status">Open the link in your private bot chat within 5 minutes.</p>}
          {sp.link === "wait" && <p role="status">Check your bot chat or try again in a minute.</p>}
          {sp.link === "failed" && <p role="alert">Couldn’t send the link. Check the bot setup and start a private chat with it.</p>}
          <p className="text-sm text-muted">
            {bot && <a className="underline" href={`https://t.me/${bot}?start=login`}>Open Telegram</a>} Send /login to your bot for a fresh link.
          </p>
          <div className="text-center text-xs text-muted">or</div>
        </div>
      )}
      {!process.env.TELEGRAM_BOT_TOKEN && <p className="mb-4 text-sm text-muted">Telegram login needs a bot token and private chat ID.</p>}
      <form action={passwordLogin} className="space-y-3">
        <input type="hidden" name="next" value={next} />
        <input name="password" type="password" placeholder="Dashboard password" className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm" />
        <button className="w-full rounded-lg bg-accent px-3 py-2 text-sm font-medium text-black">Log in</button>
      </form>
    </>
  );
}
