const text = (value) =>
  String(value ?? "")
    .normalize("NFKC")
    .toLocaleLowerCase();

export function browseWorlds(worlds, query = "", order = "recent") {
  const needle = text(query).trim();
  return worlds
    .filter(
      (world) =>
        !needle || text(`${world.name} ${world.seed}`).includes(needle),
    )
    .slice()
    .sort((a, b) => {
      if (order !== "name") {
        const age = (Number(b.updated) || 0) - (Number(a.updated) || 0);
        if (age) return age;
      }
      return (
        String(a.name).localeCompare(String(b.name), undefined, {
          numeric: true,
        }) || String(a.id).localeCompare(String(b.id))
      );
    });
}
