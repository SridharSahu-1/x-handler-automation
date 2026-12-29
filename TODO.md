# Things for you to do

Updated 30 December 2026. Tick items off as you go: change `[ ]` to `[x]`.

## 1. Now: connect your second Buffer account

- [ ] Sign in to (or create) your second account at buffer.com and connect its networks there. The free plan holds 3 channels.
- [ ] In that account, open Settings > API and create a key. Tick read and write for **posts**, **account** and **assets**.
- [ ] In the app, open **Accounts**. At the top, under Buffer accounts, give it a name, paste the key and press **Add Buffer account**. Paste it only there, never in a chat.
- [ ] Further down the same page, choose the channels for each of your accounts and press **Save**.
- [ ] Real test: make one post with an image for an account with two networks, and approve it. Then open **Posts** and check that both networks say "posted" and their links work.
- [ ] Do the same with one reel to Instagram.

If a network says **failed**, press **Try again**. If it says **not sure**, look at that network first, because the post may already be there.

## 2. Before 14 April 2027: replace your first Buffer key

Buffer stops accepting pictures and videos the old way on that date. Keys made before 3 December 2026 can't use the new way.

- [ ] In your first Buffer account, create a new key with read and write for **posts**, **account** and **assets**.
- [ ] In Vercel, open the x-handler project > Settings > Environment Variables and replace `BUFFER_API_KEY`.
- [ ] Redeploy, then post something with an image to check.

## 3. Still open from before

- [ ] Replace the Agnes API key, because the old one was pasted in a chat.
- [ ] Create the Desi Comedy accounts and connect them in Buffer.
- [ ] Decide whether to delete `chk`, the Vercel project that was made public by accident.
- [ ] Decide whether `lib/video/toys` can be deleted.

## 4. Coming up: what I'll need from you

- [ ] Classic reels: look at 10 sample reels side by side and say which styles you like. Nothing changes on your live accounts before that.
- [ ] YouTube Shorts and Facebook: connect them in Buffer when that part is ready.

## Don't

- Don't change `SESSION_SECRET` in Vercel. It protects the Buffer keys saved in the app, so you would have to paste them all again.
