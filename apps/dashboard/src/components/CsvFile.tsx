import fileIcon from '../assets/file.svg';
import upload from '../assets/upload.svg';
import { useDrop } from '../lib/fileDrop';
import MiddleTruncate from './MiddleTruncate';

// Choosing a CSV in a dialog: the attendee import and the decisions import.

/** Before a file is chosen: the whole box picks one, and takes a dropped file. */
export function DropZone({ label, note, onChoose, onDrop }: { label: string; note: string; onChoose: () => void; onDrop: (file: File) => void }) {
	const { over, handlers } = useDrop(onDrop);
	return (
		<button
			type="button"
			onClick={onChoose}
			data-autofocus
			{...handlers}
			className={`flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-8 text-center leading-normal transition-colors ${over ? 'border-med-blue bg-light-blue/50' : 'border-med-blue/60 bg-off-white hover:bg-light-blue/30'}`}
		>
			<img src={upload} alt="" width={24} height={24} />
			<span className="flex flex-col gap-1">
				<span className="text-base font-bold">{over ? 'Drop it to read it' : label}</span>
				<span className="text-sm text-med-blue">{note}</span>
			</span>
		</button>
	);
}

/** The chosen file, with Replace; dropping another file on it replaces it too. */
export function FileRow({ name, detail, onChoose, onDrop }: { name: string; detail: string; onChoose?: () => void; onDrop?: (file: File) => void }) {
	const { over, handlers } = useDrop(onDrop);
	return (
		<div
			{...handlers}
			className={`flex items-center gap-3 rounded-lg border px-4 py-3 leading-normal transition-colors ${over ? 'border-med-blue bg-light-blue/50' : 'border-line'}`}
		>
			<img src={fileIcon} alt="" width={20} height={20} className="shrink-0" />
			<div className="flex min-w-0 flex-1 flex-col">
				{/* Exports are named alike up front and told apart by the date at the end */}
				<p className="text-sm font-bold">
					<MiddleTruncate text={name} />
				</p>
				<p className="text-sm text-med-blue">{over ? 'Drop it to read this file instead' : detail}</p>
			</div>
			{onChoose && (
				<button type="button" onClick={onChoose} className="shrink-0 rounded text-sm font-semibold text-med-blue underline-offset-4 hover:underline">
					Replace
				</button>
			)}
		</div>
	);
}
