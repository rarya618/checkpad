import { buttonClass } from '@checkpad/shared/button';
import { useRef, useState } from 'react';
import alert from '../assets/alert.svg';
import { planDecisions, readDecisionFile, type DecisionFileError, type DecisionRow } from '../lib/decisionImport';
import type { DashboardEvent } from '../lib/events';
import { useStrayDropGuard } from '../lib/fileDrop';
import { decide, type ApprovalRequest } from '../lib/requests';
import { showProblem, showToast } from '../lib/toast';
import { DropZone, FileRow } from './CsvFile';
import Dialog from './Dialog';

// Approve and decline people waiting from a CSV of decisions (decisionImport.ts). Everyone it
// decides is listed with the file's reason before anything's saved, declines first since those
// most need checking; unticking someone leaves them to review.
export default function DecisionImportDialog({ event, requests, onClose }: { event: DashboardEvent; requests: ApprovalRequest[]; onClose: () => void }) {
	const [file, setFile] = useState<{ name: string; content: string | DecisionFileError } | null>(null);
	const [unticked, setUnticked] = useState<Set<string>>(new Set());
	const input = useRef<HTMLInputElement>(null);
	const choose = () => input.current?.click();
	useStrayDropGuard();

	async function read(chosen: File) {
		try {
			const content = await readDecisionFile(chosen);
			setUnticked(new Set());
			setFile({ name: chosen.name, content });
		} catch {
			showProblem('Couldn’t read that file. Try choosing it again.');
		}
	}

	// Worked out from who's waiting now, so anyone decided while this is open drops out of it
	const result = file && (typeof file.content === 'string' ? planDecisions(file.content, requests) : file.content);
	const error = result && 'kind' in result ? result : null;
	const plan = result && 'approve' in result ? result : null;
	const ticked = (rows: DecisionRow[]) => rows.filter((r) => !unticked.has(r.ticket));
	const approve = ticked(plan?.approve ?? []);
	const decline = ticked(plan?.decline ?? []);
	const total = approve.length + decline.length;
	const found = plan ? plan.approve.length + plan.decline.length : 0;
	const toggle = (ticket: string, on: boolean) => setUnticked((u) => (on ? new Set([...u].filter((t) => t !== ticket)) : new Set(u).add(ticket)));

	function save() {
		if (total === 0) return showProblem('Tick at least one person to approve or decline.');
		const saves = [...approve.map((r) => decide(event, r.ticket, 'approve', r.reason)), ...decline.map((r) => decide(event, r.ticket, 'decline', r.reason))];
		// The page shows them straight away; the toast waits until they're saved
		Promise.allSettled(saves).then((results) => {
			const failed = results.filter((r) => r.status === 'rejected').length;
			if (failed) return showProblem(`Couldn’t save ${failed} of ${total} decisions. Import the same file again to finish.`);
			showToast(`${[approve.length && `Approved ${approve.length}`, decline.length && `${approve.length ? 'declined' : 'Declined'} ${decline.length}`].filter(Boolean).join(', ')}`);
		});
		onClose();
	}

	return (
		<Dialog
			title="Import decisions"
			description="Approve and decline people from a CSV with their guest ID and a decision. You check it before anything’s saved."
			onClose={onClose}
			className="w-[560px]"
			footer={
				<div className="flex flex-wrap justify-end gap-3">
					<button type="button" onClick={onClose} className={buttonClass('secondary')}>
						Cancel
					</button>
					{found > 0 ? (
						<button type="button" onClick={save} className={buttonClass('primary')}>
							{total > 0 ? `Save ${total} decision${total === 1 ? '' : 's'}` : 'Save decisions'}
						</button>
					) : (
						<button type="button" onClick={choose} className={buttonClass('primary')}>
							{file ? 'Choose another file' : 'Choose file'}
						</button>
					)}
				</div>
			}
		>
			<input
				ref={input}
				type="file"
				accept=".csv,text/csv"
				aria-label="Decisions CSV"
				className="hidden"
				onChange={(e) => {
					const chosen = e.target.files?.[0];
					e.target.value = '';
					if (chosen) read(chosen);
				}}
			/>
			{file ? (
				<FileRow name={file.name} detail={error?.kind === 'not-csv' ? error.fileType : 'CSV file'} onChoose={choose} onDrop={read} />
			) : (
				<>
					<DropZone label="Choose the decisions CSV, or drop it here" note="From a spreadsheet, or an AI tool like Claude" onChoose={choose} onDrop={read} />
					<div className="flex flex-col gap-1 text-sm leading-normal">
						<p className="font-bold">Columns it needs</p>
						<ul className="flex list-disc flex-col gap-0.5 pl-4 marker:text-med-blue">
							<li>guest_id: as in Luma’s guest list, or the ticket number</li>
							<li>decision: approve or decline</li>
							<li>reason: optional, kept with each decision</li>
						</ul>
					</div>
				</>
			)}

			{error && (
				<div role="alert" className="flex items-start gap-3 rounded-lg bg-light-blue/60 px-4 py-3.5 leading-normal">
					<img src={alert} alt="" width={20} height={20} className="mt-0.5 shrink-0" />
					<div className="flex min-w-0 flex-1 flex-col gap-1">
						<p className="text-sm font-bold">We can’t read this file</p>
						<p className="text-sm">
							{error.kind === 'not-csv'
								? `Save the decisions as a CSV, not ${error.fileType === 'Excel file' ? 'an Excel file' : `a ${error.fileType.replace(' file', '')} file`}.`
								: `It needs ${error.missing.map((m) => `a “${m === 'guest ID' ? 'guest_id' : m}” column`).join(' and ')}.`}
						</p>
					</div>
				</div>
			)}

			{plan && (
				<>
					{found === 0 && (
						<p role="status" className="text-sm leading-normal">
							This file doesn’t decide anyone who’s still to review.
						</p>
					)}
					<People label="Decline" rows={plan.decline} chosen={decline.length} unticked={unticked} onToggle={toggle} />
					<People label="Approve" rows={plan.approve} chosen={approve.length} unticked={unticked} onToggle={toggle} />
					{(plan.alreadyDecided > 0 || plan.skipped.size > 0) && (
						<div className="flex flex-col gap-1 text-sm leading-normal">
							<p className="font-bold">Left as they are</p>
							{plan.alreadyDecided > 0 && (
								<p>
									Already approved or declined here <span className="text-med-blue">· {plan.alreadyDecided === 1 ? '1 person' : `${plan.alreadyDecided} people`}</span>
								</p>
							)}
							{[...plan.skipped].map(([reason, rows]) => (
								<p key={reason}>
									{reason}{' '}
									<span className="text-med-blue">
										· {rows.length === 1 ? 'Row' : 'Rows'} {rows.slice(0, SHOWN_ROWS).join(', ')}
										{rows.length > SHOWN_ROWS && ` and ${rows.length - SHOWN_ROWS} more`}
									</span>
								</p>
							))}
						</div>
					)}
				</>
			)}
		</Dialog>
	);
}

const SHOWN_ROWS = 12;

function People({ label, rows, chosen, unticked, onToggle }: { label: string; rows: DecisionRow[]; chosen: number; unticked: Set<string>; onToggle: (ticket: string, on: boolean) => void }) {
	if (rows.length === 0) return null;
	return (
		<fieldset className="min-w-0">
			<legend className="pb-1 text-base leading-normal font-semibold">
				{label} <span className="text-sm font-normal text-med-blue tabular-nums">{chosen === rows.length ? chosen : `${chosen} of ${rows.length}`}</span>
			</legend>
			{rows.map((r) => (
				<label key={r.ticket} className="flex cursor-pointer items-start gap-3 py-1.5 max-md:min-h-11">
					<input type="checkbox" checked={!unticked.has(r.ticket)} onChange={(e) => onToggle(r.ticket, e.target.checked)} className="mt-1 size-4 shrink-0 accent-dark-blue" />
					<span className="flex min-w-0 flex-col leading-normal break-words">
						<span className="text-base">{r.name || r.ticket}</span>
						<span className="text-sm text-med-blue">{r.reason || 'No reason given'}</span>
					</span>
				</label>
			))}
		</fieldset>
	);
}
