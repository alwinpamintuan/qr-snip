import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';
import { directoryFiles, releaseDirectory, releaseEpoch, runtimeArchives, sourceArchive } from './release-files.mjs';

const sourceEpoch = releaseEpoch();
await rm(releaseDirectory, { recursive: true, force: true });
await mkdir(releaseDirectory, { recursive: true });

const archives = await Promise.all(runtimeArchives.map(async ({ name, target }) => ({
  name,
  files: await directoryFiles(resolve('.output', target)),
})));
archives.push({ name: sourceArchive, files: trackedSourceFiles() });

for (const archive of archives) {
  const output = join(releaseDirectory, archive.name);
  await writeFile(output, await createZip(archive.files, sourceEpoch));
  console.log(`Created ${relative(process.cwd(), output)} (${archive.files.length} files).`);
}

function trackedSourceFiles() {
  const output = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' });
  return output.split('\0').filter(Boolean).sort().map((name) => ({ path: resolve(name), name }));
}

async function createZip(files, epoch) {
  const localRecords = [];
  const centralRecords = [];
  let offset = 0;
  const { date, time } = dosTimestamp(epoch);

  for (const file of files) {
    const data = await readFile(file.path);
    const compressed = deflateRawSync(data, { level: 9 });
    const name = Buffer.from(file.name, 'utf8');
    const checksum = crc32(data);
    const mode = (await stat(file.path)).mode & 0xffff;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    localRecords.push(local, name, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x0314, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(date, 14);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE((mode << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    centralRecords.push(central, name);
    offset += local.length + name.length + compressed.length;
  }

  const centralDirectory = Buffer.concat(centralRecords);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...localRecords, centralDirectory, end]);
}

function dosTimestamp(epoch) {
  const date = new Date(Math.max(epoch * 1000, Date.UTC(1980, 0, 1)));
  return {
    time: (date.getUTCHours() << 11) | (date.getUTCMinutes() << 5) | Math.floor(date.getUTCSeconds() / 2),
    date: ((date.getUTCFullYear() - 1980) << 9) | ((date.getUTCMonth() + 1) << 5) | date.getUTCDate(),
  };
}
