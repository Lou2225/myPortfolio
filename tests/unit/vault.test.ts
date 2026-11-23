import fs from "fs/promises";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  validateVaultFileHeader,
  writeVaultFile,
  readVaultFile,
  deleteVaultFile,
  extractZipOrDocxPreview,
} from "@/lib/vaultStorage";
import { parseDelimitedRows } from "@/lib/vaultFileUtils";
import { vaultDocumentMetadataSchema } from "@/lib/validation";
import {
  saveVaultDocument,
  getVaultDocumentById,
  updateVaultDocument,
  deleteVaultDocument,
  getVaultStats,
  getLocalVaultStorageDir,
} from "@/lib/vaultDb";
import { GET as vaultGetHandler } from "@/app/api/admin/vault/route";
import type { VaultDocument } from "@/types/vault";

/**
 * Builds a minimal uncompressed (STORE method=0) valid ZIP buffer in memory
 * for testing ZIP archive listing and DOCX XML extraction without external libs.
 */
function buildMinimalZip(entries: { name: string; content: string }[]): Buffer {
  const localParts: Buffer[] = [];
  const cdParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const dataBuf = Buffer.from(entry.content, "utf8");

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8); // STORE
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    const cdHeader = Buffer.alloc(46);
    cdHeader.writeUInt32LE(0x02014b50, 0);
    cdHeader.writeUInt16LE(20, 4);
    cdHeader.writeUInt16LE(20, 6);
    cdHeader.writeUInt16LE(0, 8);
    cdHeader.writeUInt16LE(0, 10); // STORE
    cdHeader.writeUInt32LE(dataBuf.length, 20);
    cdHeader.writeUInt32LE(dataBuf.length, 24);
    cdHeader.writeUInt16LE(nameBuf.length, 28);
    cdHeader.writeUInt16LE(0, 30);
    cdHeader.writeUInt16LE(0, 32);
    cdHeader.writeUInt32LE(offset, 42);

    localParts.push(localHeader, nameBuf, dataBuf);
    cdParts.push(cdHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const cdBuffer = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, cdBuffer, eocd]);
}

describe("Private Document Vault Integrity & Security Pipeline", () => {
  describe("Magic-Byte & Universal Media Header Validation", () => {
    it("recognizes valid PDF magic bytes (%PDF-)", () => {
      const pdfBuffer = Buffer.from("%PDF-1.7\nSample PDF payload content");
      const res = validateVaultFileHeader(pdfBuffer, "application/pdf", "tor.pdf");
      expect(res.valid).toBe(true);
      expect(res.detectedMime).toBe("application/pdf");
      expect(res.extension).toBe("pdf");
      expect(res.fileType).toBe("pdf");
    });

    it("recognizes valid PNG, JPEG, GIF, and WEBP magic bytes", () => {
      const pngHeader = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
      ]);
      const pngRes = validateVaultFileHeader(pngHeader, "image/png", "diploma.png");
      expect(pngRes.valid).toBe(true);
      expect(pngRes.detectedMime).toBe("image/png");
      expect(pngRes.fileType).toBe("image");

      const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
      const jpegRes = validateVaultFileHeader(jpegHeader, "application/octet-stream", "IMG_2026");
      expect(jpegRes.valid).toBe(true);
      expect(jpegRes.detectedMime).toBe("image/jpeg");
      expect(jpegRes.extension).toBe("jpg");

      const gifHeader = Buffer.from("GIF89a\x01\x00\x01\x00", "ascii");
      const gifRes = validateVaultFileHeader(gifHeader, "image/gif", "demo.gif");
      expect(gifRes.valid).toBe(true);
      expect(gifRes.detectedMime).toBe("image/gif");

      const webpHeader = Buffer.concat([
        Buffer.from("RIFF", "ascii"),
        Buffer.from([0x20, 0x00, 0x00, 0x00]),
        Buffer.from("WEBP", "ascii"),
      ]);
      const webpRes = validateVaultFileHeader(webpHeader, "image/webp", "scan.webp");
      expect(webpRes.valid).toBe(true);
      expect(webpRes.detectedMime).toBe("image/webp");
      expect(webpRes.extension).toBe("webp");
    });

    it("accepts mobile gallery HEIC, AVIF, MP4/MOV video, WebM, and MP3 audio", () => {
      const heicHeader = Buffer.concat([
        Buffer.from([0x00, 0x00, 0x00, 0x18]),
        Buffer.from("ftypheic\x00\x00\x00\x00", "ascii"),
      ]);
      const heicRes = validateVaultFileHeader(heicHeader, "", "IMG_8821.HEIC");
      expect(heicRes.valid).toBe(true);
      expect(heicRes.detectedMime).toBe("image/heic");
      expect(heicRes.fileType).toBe("image");

      const avifHeader = Buffer.concat([
        Buffer.from([0x00, 0x00, 0x00, 0x18]),
        Buffer.from("ftypavif\x00\x00\x00\x00", "ascii"),
      ]);
      const avifRes = validateVaultFileHeader(avifHeader, "", "photo.avif");
      expect(avifRes.valid).toBe(true);
      expect(avifRes.detectedMime).toBe("image/avif");

      const mp4Header = Buffer.concat([
        Buffer.from([0x00, 0x00, 0x00, 0x20]),
        Buffer.from("ftypisom\x00\x00\x02\x00", "ascii"),
      ]);
      const mp4Res = validateVaultFileHeader(mp4Header, "video/mp4", "clip.mp4");
      expect(mp4Res.valid).toBe(true);
      expect(mp4Res.detectedMime).toBe("video/mp4");
      expect(mp4Res.fileType).toBe("video");

      const webmHeader = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x00]);
      const webmRes = validateVaultFileHeader(webmHeader, "video/webm", "screen.webm");
      expect(webmRes.valid).toBe(true);
      expect(webmRes.detectedMime).toBe("video/webm");
      expect(webmRes.fileType).toBe("video");

      const mp3Header = Buffer.from("ID3\x04\x00\x00\x00\x00\x00\x00", "ascii");
      const mp3Res = validateVaultFileHeader(mp3Header, "audio/mpeg", "voice_note.mp3");
      expect(mp3Res.valid).toBe(true);
      expect(mp3Res.detectedMime).toBe("audio/mpeg");
      expect(mp3Res.fileType).toBe("audio");
    });

    it("accepts Office DOCX/XLSX, CSV, JSON, and plain text files", () => {
      const zipMagic = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
      const docxRes = validateVaultFileHeader(zipMagic, "", "resume.docx");
      expect(docxRes.valid).toBe(true);
      expect(docxRes.fileType).toBe("document");
      expect(docxRes.extension).toBe("docx");

      const csvRes = validateVaultFileHeader(
        Buffer.from("name,score\nLou,100\n", "utf8"),
        "text/csv",
        "grades.csv"
      );
      expect(csvRes.valid).toBe(true);
      expect(csvRes.fileType).toBe("text");
      expect(csvRes.detectedMime).toBe("text/csv");

      const jsonRes = validateVaultFileHeader(
        Buffer.from('{"ok":true}', "utf8"),
        "application/json",
        "config.json"
      );
      expect(jsonRes.valid).toBe(true);
      expect(jsonRes.fileType).toBe("text");
      expect(jsonRes.detectedMime).toBe("application/json");
    });

    it("rejects executable binaries (Windows PE, Linux ELF) and dangerous extensions", () => {
      const exeBuffer = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]);
      const exeRes = validateVaultFileHeader(exeBuffer, "application/octet-stream", "malware.exe");
      expect(exeRes.valid).toBe(false);
      expect(exeRes.error).toBeDefined();

      const elfBuffer = Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01]);
      const elfRes = validateVaultFileHeader(elfBuffer, "application/octet-stream", "payload.bin");
      expect(elfRes.valid).toBe(false);

      const batRes = validateVaultFileHeader(
        Buffer.from("@echo off\ndel *.*", "utf8"),
        "text/plain",
        "run.bat"
      );
      expect(batRes.valid).toBe(false);
    });

    it("rejects files under 4 bytes", () => {
      const tinyBuffer = Buffer.from([0x01, 0x02]);
      const res = validateVaultFileHeader(tinyBuffer, "application/pdf", "short.pdf");
      expect(res.valid).toBe(false);
      expect(res.error).toContain("too small");
    });
  });

  describe("Inline Preview Extractors (DOCX, ZIP, CSV)", () => {
    it("extracts readable archive entries from ZIP buffers", () => {
      const zipBuf = buildMinimalZip([
        { name: "notes/readme.txt", content: "Hello Vault" },
        { name: "data/metrics.csv", content: "a,b\n1,2" },
      ]);
      const preview = extractZipOrDocxPreview(zipBuf, "backup.zip");
      expect(preview?.kind).toBe("zip-entries");
      expect(preview?.entries).toHaveLength(2);
      expect(preview?.entries?.[0]?.name).toBe("notes/readme.txt");
    });

    it("extracts readable text paragraphs from DOCX buffers", () => {
      const docxBuf = buildMinimalZip([
        {
          name: "word/document.xml",
          content:
            "<w:document><w:body><w:p><w:r><w:t>Hello Lou &amp; Team</w:t></w:r></w:p></w:body></w:document>",
        },
      ]);
      const preview = extractZipOrDocxPreview(docxBuf, "report.docx");
      expect(preview?.kind).toBe("docx-text");
      expect(preview?.text).toBe("Hello Lou & Team");
    });

    it("parses CSV rows respecting quoted commas", () => {
      const rows = parseDelimitedRows('Name,Role\n"Valdellon, Lou","Full-Stack Dev"\n');
      expect(rows).toEqual([
        ["Name", "Role"],
        ["Valdellon, Lou", "Full-Stack Dev"],
      ]);
    });
  });

  describe("Metadata Validation Schema", () => {
    it("validates valid vault metadata", () => {
      const result = vaultDocumentMetadataSchema.safeParse({
        title: "Official Transcript of Records",
        category: "academic",
        tags: ["TOR", "University", "Graduation"],
        notes: "Certified true copy sealed by registrar.",
        pinned: true,
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.title).toBe("Official Transcript of Records");
        expect(result.data.category).toBe("academic");
        expect(result.data.pinned).toBe(true);
      }
    });

    it("rejects too short title or invalid category", () => {
      const result = vaultDocumentMetadataSchema.safeParse({
        title: "A",
        category: "unknown_category_xyz",
      });

      expect(result.success).toBe(false);
    });
  });

  describe("Encrypted Storage Operations & File Persistence", () => {
    it("encrypts at rest (AES-256-GCM LVLT1 header), decrypts on read, and deletes cleanly", async () => {
      const testContent = Buffer.from("SECURE_VAULT_CONTENT_CONFIDENTIAL_12345");
      const storageKey = await writeVaultFile("test-file-id-123", testContent, "txt");
      expect(storageKey).toBeDefined();

      // Verify bytes written on disk are encrypted with LVLT1 magic header (not plaintext)
      const rawDiskBytes = await fs.readFile(
        path.join(getLocalVaultStorageDir(), storageKey)
      );
      expect(rawDiskBytes.subarray(0, 5).toString("ascii")).toBe("LVLT1");
      expect(rawDiskBytes.toString("utf8")).not.toContain("SECURE_VAULT_CONTENT");

      const readBack = await readVaultFile(storageKey);
      expect(readBack).not.toBeNull();
      expect(readBack?.toString()).toBe("SECURE_VAULT_CONTENT_CONFIDENTIAL_12345");

      const deleted = await deleteVaultFile(storageKey);
      expect(deleted).toBe(true);

      const readAfterDelete = await readVaultFile(storageKey);
      expect(readAfterDelete).toBeNull();
    });
  });

  describe("Vault Database Record CRUD", () => {
    const testDocId = "test-doc-unit-" + Date.now();
    const testDoc: VaultDocument = {
      id: testDocId,
      title: "Unit Test Passport Clearance",
      originalFilename: "passport_scan.pdf",
      storageKey: "unit-test-key-" + Date.now(),
      fileSize: 1024,
      mimeType: "application/pdf",
      fileType: "pdf",
      category: "government",
      tags: ["ID", "Gov"],
      notes: "Unit test record",
      uploadedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      pinned: false,
    };

    it("saves, retrieves, updates, and deletes document records", async () => {
      await saveVaultDocument(testDoc);

      const fetched = await getVaultDocumentById(testDocId);
      expect(fetched).not.toBeNull();
      expect(fetched?.title).toBe(testDoc.title);

      const updated = await updateVaultDocument(testDocId, {
        title: "Updated Passport Clearance",
        pinned: true,
      });
      expect(updated?.title).toBe("Updated Passport Clearance");
      expect(updated?.pinned).toBe(true);

      const stats = await getVaultStats();
      expect(stats.totalFiles).toBeGreaterThanOrEqual(1);

      const deleted = await deleteVaultDocument(testDocId);
      expect(deleted?.id).toBe(testDocId);

      const fetchAfterDelete = await getVaultDocumentById(testDocId);
      expect(fetchAfterDelete).toBeNull();
    });
  });

  describe("Authentication Gate Protection", () => {
    it("locks out unauthenticated requests with HTTP 401", async () => {
      const req = new Request("http://localhost:3000/api/admin/vault");
      const res = await vaultGetHandler(req);
      expect(res.status).toBe(401);

      const body = await res.json();
      expect(body.error).toBe("Unauthorized");
    });
  });
});
