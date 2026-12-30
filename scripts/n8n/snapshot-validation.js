// Eingebettet in den isolierten n8n-Testknoten; EduPublishingValidate wird
// aus dem versionierten JSON-Schema generiert.
function publishingValidationErrors(issue) {
  if (!EduPublishingValidate(issue)) return ['Schema ungültig.'];
  const nonBlank = (value, minimum = 1) => typeof value === 'string' && Array.from(value.trim()).length >= minimum;
  if (!['title', 'subject', 'intro', 'closing'].every((key) => nonBlank(issue[key]))) return ['Pflichttext fehlt.'];
  if (issue.ghostTags && !issue.ghostTags.every((tag) => nonBlank(tag))) return ['Ghost-Tag ist leer.'];
  const seen = new Set();
  for (const entry of issue.entries) {
    if (!nonBlank(entry.title) || !nonBlank(entry.source) || !nonBlank(entry.summary, 30) || !nonBlank(entry.relevance, 10)
        || !entry.tags.every((tag) => nonBlank(tag)) || seen.has(entry.url)) return ['Eintrag ist ungültig.'];
    seen.add(entry.url);
    if (entry.image && !nonBlank(entry.image.alt)) return ['Bildtext fehlt.'];
    if (entry.material && (!nonBlank(entry.material.materialType) || !nonBlank(entry.material.license)
        || !entry.material.subjects.every((item) => nonBlank(item)) || !entry.material.gradeLevels.every((item) => nonBlank(item)))) return ['Materialangaben sind ungültig.'];
  }
  return [];
}
