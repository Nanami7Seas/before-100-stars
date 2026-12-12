# Security and sensitive material

If a snapshot, attribution notice or source link exposes a credential or private information, contact the operator of that copy privately. Include the exhibit URL, stage, path and line. Describe the type of information without pasting the value. Do the same for a suspected security defect. Please avoid public issues for sensitive reports.

On GitHub, use **Security → Report a vulnerability** when private reporting is enabled. A maintainer preparing a public copy should enable [private reporting](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability) or provide a monitored private contact before launch.

## Maintainer response

1. Check the report against the pinned files without running them. Remove the affected preview from distribution if necessary. Avoid publishing sensitive details in logs or patches.
2. Coordinate privately with the upstream owner for any credential rotation. Revocation comes before history cleanup.
3. Fix the selector, redaction rule or renderer. Add an inert regression fixture. Rebuild the affected snapshot, records, downloads, screenshots and static pages. Inspect previously published artifacts and caches.
4. Document the impact and correction without revealing the original value. Ask the reporter before naming them.

## Boundaries

- The site reads archived content as untrusted text. It loads no historical image, script, SVG or iframe. Code examples are historical exhibits. Do not run them.
- Git collection reads bare objects, never checks them out and never installs dependencies from a candidate repository. Use an up-to-date Git version. Keep raw caches private and separate from the static output.
- Anonymous lookups send requests directly to GitHub. A deployment needs no token. Use a narrowly scoped read token only while collecting current repository metadata if necessary.
- Contributions can include code. Review workflow and script changes before running them with privileges. The pull-request workflow uses read-only permissions and no collector secrets.

## 中文

如果快照中出现密钥或个人资料，或你发现了安全缺陷，请私下联系该站点维护者。仅提供展品链接、阶段、文件位置和问题类型，不要复制敏感值或在公开 Issue 中披露。启用私密报告的仓库可通过 **Security → Report a vulnerability** 提交。维护者应先控制暴露范围、联系上游处理密钥，再修正采集规则、回归测试并检查历史发布产物。
