# Additional MariaDB data

`scripts/import-additional-data.mjs` imports the site's exported base content,
service descriptions, building content and English dictionaries into
`arcpol_documents` under `source-*-v1` keys. It also stores a one-time text
snapshot of source templates and modules as `source-project-text-files-v1`.
These are snapshots, not a live synchronization mechanism: the application
still uses its source files for some of this content. Existing snapshots are
not silently overwritten when the import is run again.

PDFs under `public/documents` are copied to `arcpol_stored_files` and
`arcpol_stored_file_chunks`. Each file is split into chunks of up to 1 MiB,
with its size and SHA-256 digest stored in the metadata. The published files
remain on disk, because the current website serves them from that location.
To reconstruct the imported PDFs into a **new** directory without overwriting
existing files, run:

```sh
node scripts/export-stored-documents.mjs /path/to/new/restore-directory
```

The export verifies every reconstructed file against the stored digest. The
database backup must include both `arcpol_stored_files` and
`arcpol_stored_file_chunks`; the server's full `mariadb-dump` backup includes
both. Backups and public files remain separate copies on the same server unless
they are copied to another location.

The public Telegram archives in this checkout are filtered and do not contain
the full original Telegram export. The original export and any private inbox
and review files on the former computer require a separate inventory and import.
