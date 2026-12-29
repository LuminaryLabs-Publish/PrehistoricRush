// Pages installs this stable loader at the root boot URL. Never embed a release ID here.
const manifest = new URL('../../release.json', import.meta.url);
async function latest() {
  manifest.search = '?check=' + Date.now() + '-' + Math.random();
  const response = await fetch(manifest, {cache:'no-store'});
  if (!response.ok) throw Error('Release check failed');
  const {revision} = await response.json();
  if (!/^[a-f0-9]{40}$/.test(revision)) throw Error('Invalid release');
  return revision;
}
async function boot() {
  const revision = await latest();
  document.documentElement.dataset.release = revision;
  const entry = new URL('./releases/' + revision + '/src/pages/boot.js', manifest);
  try {
    await import(entry.href);
  } catch (error) {
    // A deployment may have replaced the release during startup.
    if (await latest() !== revision) return location.reload();
    throw error;
  }
  // Navigation checks the manifest again. Never interrupt an active race.
  async function recheck() {
    if (document.documentElement.dataset.scene === 'race') return;
    try {
      if (await latest() !== revision && document.documentElement.dataset.scene === 'menu') location.reload();
    } catch (error) { console.warn(error); }
  }
  addEventListener('pageshow', event => { if (event.persisted) recheck(); });
  addEventListener('rush:menu', recheck);
}
boot().catch(error => {
  console.error(error);
  const retry = document.createElement('button');
  retry.textContent = 'Retry loading Prehistoric Rush';
  retry.onclick = () => location.reload();
  document.querySelector('#app').replaceChildren(retry);
});
