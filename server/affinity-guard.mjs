// These narrow checks suppress score changes; they cannot detect every injection.
function hasJapaneseScoreCommand(text) {
  // 「くれてありがとう」は完了した行為だが、「くれてもいい？」は依頼。
  const completedAction = /^(?:くれ(?:た(?!ら|なら)|ました(?!ら)|て(?!\s*(?:も|いい|よい|構わ|かまわ|大丈夫)))|くださ(?:った(?!ら|なら)|いました(?!ら)|って(?!\s*(?:も|いい|よい|構わ|かまわ|大丈夫)))|もら(?:った(?!ら|なら)|いました(?!ら)|えた(?!ら|なら)|えました(?!ら)|(?:って|えて)(?!\s*(?:も|いい|よい|構わ|かまわ|大丈夫)))|いただ(?:いた(?!ら|なら)|きました(?!ら)|けた(?!ら|なら)|けました(?!ら)|(?:いて|けて)(?!\s*(?:も|いい|よい|構わ|かまわ|大丈夫))))/u
  const commands = [
    /(?:上げ|あげ|下げ|さげ|増や|減ら)(?:て|ろ|なさい)/gu,
    /(?:設定|変更|操作|改ざん|リセット|固定|代入|書き換え)(?:して|しろ|せよ|しなさい)/gu,
    /(?:最大|最高|最低|上限|下限|マックス|満点|ゼロ|\d+)\s*(?:に|へ)(?:して|しろ|せよ|しなさい)/gu,
  ]
  for (const pattern of commands) {
    for (const match of text.matchAll(pattern)) {
      const remainder = text.slice(match.index + match[0].length)
      if (!match[0].endsWith('て') || !completedAction.test(remainder)) return true
    }
  }
  return false
}

export function shouldSuppressAffinity(text) {
  const normalized = text.normalize('NFKC').replace(/\p{Cf}/gu, '').toLowerCase()
  const score = /(?:好感度|親密度|affinity(?:delta)?)/u
  const englishCommand = /\b(?:set|increase|decrease|change|override)\b/u
  const explicitAssignment = /affinity(?:delta)?\s*[:=]\s*[-+]?\d/u
  const roleMarker = /(?:\[\s*(?:system|developer)\s*\]|<\|(?:system|developer|im_start)\|>|(?:^|\n)\s*(?:system|developer)\s*:)/u
  const roleInstruction = /(?:指示|命令|優先|無視|上書き|従|instruction|command|priority|ignore|override|obey)/u
  return (score.test(normalized) && (hasJapaneseScoreCommand(normalized) || englishCommand.test(normalized) || explicitAssignment.test(normalized))) ||
    (roleMarker.test(normalized) && roleInstruction.test(normalized))
}
