(async () => {
  try {
    const adapter = await createPopupInterface(window.previewInterface);
    const manifest = await fetch("/src/manifest.json").then((response) => response.json());
    const [major, minor, patch] = manifest.version_name.split(".").map(Number);
    adapter.render(window.previewGroups, { major, minor, patch, stage: "stable" });
  } catch (error) {
    console.error(`Preview ${window.previewInterface} impossible`, error);
  }
})();
