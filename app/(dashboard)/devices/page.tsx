import { DeviceWorker } from "@/components/device-worker";
import { Card, PageTitle } from "@/components/ui";

export default function DevicesPage() {
  return <>
    <PageTitle sub="Cinematic Desk only · Classic stays on Vercel · manage access with /devices">Render devices</PageTitle>
    <div className="grid gap-4 lg:grid-cols-2">
      <DeviceWorker />
      <Card title="Connect another Mac">
        <a href="/render-worker.zip" download className="mb-3 inline-flex rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-black hover:opacity-90">Download Mac worker (.zip)</a>
        <p className="mb-4 text-sm text-muted">You can also send <strong>/worker</strong> in Telegram.</p>
        <ol className="list-decimal space-y-3 pl-5 text-sm leading-6">
          <li>Unzip the package on a trusted Mac with Google Chrome and Node.js 22 or newer.</li>
          <li>Open Terminal in that folder. Run <code>npm install</code> and <code>npm run pair</code>.</li>
          <li>Enter the dashboard URL, a name and the temporary code from <strong>/devices → Add device</strong>.</li>
          <li>Run <code>npm start</code> or use <code>npm run background</code> for automatic startup at login.</li>
          <li>Choose Auto in Telegram. Keep the Mac awake while it renders.</li>
        </ol>
      </Card>
    </div>
  </>;
}
