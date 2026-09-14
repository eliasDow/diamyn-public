# Provenance and publication

This directory is a curated working-tree snapshot of the original Diamyn repositories, with cleanup applied afterward. [SOURCE-MANIFEST.json](../SOURCE-MANIFEST.json) records the source commit IDs and the major modifications.

Included: Python application source and tests, the Lit frontend, and C# VSTO add-in source and assets.

Excluded: original Git history, signing keys, certificates, generated installers, local environment files, local user records, the old marketing site, unfinished chat-framework experiments, and obsolete operational automation. The original repositories remain separate from this showcase.

## Licensing

The original backend repository described its code as proprietary; the frontend package metadata contained an ISC identifier. This snapshot does not infer a new license grant from that inconsistent metadata. No repository-wide open-source license has been selected. Copyright and third-party dependency licenses continue to apply.

A public source repository can be shared for review without granting broad reuse rights. If the owner wants an open-source release, confirm ownership of the included source/assets and select an appropriate license before adding a repository-wide `LICENSE` file. Dependency licenses are not replaced by that choice.

## Publishing this snapshot

Start a fresh repository from this directory instead of making the old histories public. Review the staged file list and run the publication check before pushing. The check reports suspect paths and rule names without printing matching values. It is a limited source-tree check, not a credential-history audit or guarantee that no sensitive content exists.

Repository visibility, remotes, publishing, and signing infrastructure are intentionally left to the owner. No public deployment or GitHub visibility change is performed by the cleanup.
