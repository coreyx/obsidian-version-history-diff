import { createTwoFilesPatch } from 'diff';
import { Diff2HtmlConfig, html } from 'diff2html';
import { App, Modal, Platform, sanitizeHTMLToDom, TFile } from 'obsidian';
import FileModal from './file_modal';
import type { vItem } from './interfaces';
import type OpenSyncHistoryPlugin from './main';
import {
	capForPair,
	clampFractions,
	DEFAULT_PANE_FRACTION,
	fractionFromDrag,
	PaneSide,
} from './pane_sizing';

/** How far one arrow-key press moves a divider, as a share of the modal. */
const KEY_STEP = 0.02;

export default abstract class DiffView extends Modal {
	plugin: OpenSyncHistoryPlugin;
	app: App;
	file: TFile;
	leftVList: vItem[];
	rightVList: vItem[];
	leftActive: number;
	rightActive: number;
	rightContent: string;
	leftContent: string;
	syncHistoryContentContainer: HTMLElement;
	leftHistory: HTMLElement[];
	rightHistory: HTMLElement[];
	htmlConfig: Diff2HtmlConfig;
	ids: { left: number; right: number };
	/** The two pane dividers, once the panes have been added to the modal. */
	dividers: Partial<Record<PaneSide, HTMLElement>> = {};

	constructor(plugin: OpenSyncHistoryPlugin, app: App, file: TFile) {
		super(app);
		this.plugin = plugin;
		this.app = app;
		this.file = file;
		this.modalEl.addClasses(['mod-sync-history', 'diff']);
		this.leftVList = [];
		this.rightVList = [];
		this.rightActive = 0;
		this.leftActive = 1;
		this.rightContent = '';
		this.leftContent = '';
		this.ids = { left: 0, right: 0 };
		//@ts-expect-error, will be filled with the correct data later
		this.leftHistory = [null];
		//@ts-expect-error, will be filled with the correct data later
		this.rightHistory = [null];
		this.htmlConfig = {
			diffStyle: this.plugin.settings.diffStyle,
			matchWordsThreshold: this.plugin.settings.matchWordsThreshold,
			outputFormat: this.plugin.settings.outputFormat,
		};
		this.containerEl.addClass('diff');
		// @ts-ignore
		this.syncHistoryContentContainer = this.contentEl.createDiv({
			cls: ['sync-history-content-container', 'diff'],
		});
		if (this.plugin.settings.colorBlind) {
			this.syncHistoryContentContainer.addClass('colorblind');
		}
	}

	onOpen() {
		super.onOpen();
		// in onOpen() of the child classes these calls need to be implemented

		// initial versions are different
		//

		// same
		// const diff = this.getDiff();
		// this.makeHistoryLists(FILE_REC_WARNING);

		// // Sync needs to make buttons as well
		// //

		// // same
		// this.basicHtml(diff);

		// // appending the versions is different
		// //

		// // same
		// this.makeMoreGeneralHtml();
	}

	abstract getInitialVersions(): Promise<void | boolean>;

	abstract appendVersions(): void;

	public getDiff(): string {
		// the second type is needed for the Git view, it reimplements getDiff
		// get diff
		const uDiff = createTwoFilesPatch(
			this.file.basename,
			this.file.basename,
			this.leftContent,
			this.rightContent
		);

		// create HTML from diff
		const diff = html(uDiff, this.htmlConfig);
		return diff;
	}

	public makeHistoryLists(warning: string): void {
		// create both history lists
		this.leftHistory = this.createHistory(this.contentEl, true, warning);
		this.rightHistory = this.createHistory(this.contentEl, false, warning);
	}

	private createHistory(
		el: HTMLElement,
		left: boolean = false,
		warning: string
	): HTMLElement[] {
		const syncHistoryListContainer = el.createDiv({
			cls: 'sync-history-list-container',
		});
		if (left) {
			const showFile = syncHistoryListContainer.createEl('button', {
				cls: 'mod-cta',
				text: 'Render this version',
			});
			showFile.addEventListener('click', () => {
				new FileModal(
					this.plugin,
					this.app,
					this.leftContent,
					this.file,
					warning
				).open();
			});
		}
		const syncHistoryList = syncHistoryListContainer.createDiv({
			cls: 'sync-history-list',
		});
		return [syncHistoryListContainer, syncHistoryList];
	}

	public basicHtml(diff: string, diffType: string): void {
		// set title
		this.titleEl.setText(diffType);
		// add diff to container
		const goodHTML = sanitizeHTMLToDom(diff);
		this.syncHistoryContentContainer.replaceChildren(goodHTML);

		// add history lists and diff to DOM
		this.contentEl.appendChild(this.leftHistory[0]);
		if (!Platform.isMobile) {
			this.contentEl.appendChild(this.makeDivider('left'));
		}
		this.contentEl.appendChild(this.syncHistoryContentContainer);
		if (!Platform.isMobile) {
			this.contentEl.appendChild(this.makeDivider('right'));
		}
		this.contentEl.appendChild(this.rightHistory[0]);
		// the mobile layout stacks the panes and sizes them in CSS instead
		if (!Platform.isMobile) {
			this.applyFractions();
		}
	}

	/**
	 * Creates the draggable divider that sits next to one of the version
	 * lists. It is an ARIA separator so it can be focused and operated from the
	 * keyboard as well as the pointer.
	 *
	 * @param side - which list this divider resizes
	 */
	private makeDivider(side: PaneSide): HTMLElement {
		const divider = createDiv({
			cls: ['diff-pane-divider', 'diff-pane-divider-' + side],
			attr: {
				role: 'separator',
				'aria-orientation': 'vertical',
				'aria-label': `Resize the ${side} version list`,
				tabindex: '0',
			},
		});
		this.dividers[side] = divider;

		// state of the drag in progress, null while idle
		let drag: { x: number; start: number; total: number } | null = null;

		divider.addEventListener('pointerdown', (evt) => {
			if (evt.button !== 0) {
				return;
			}
			drag = {
				x: evt.clientX,
				start: this.getFraction(side),
				total: this.contentEl.getBoundingClientRect().width,
			};
			// capturing keeps the drag alive when the pointer leaves the thin
			// divider; it throws for pointers the browser doesn't know
			try {
				divider.setPointerCapture(evt.pointerId);
			} catch {
				/* a drag still works while the pointer stays over the divider */
			}
			divider.addClass('is-dragging');
			evt.preventDefault();
		});
		divider.addEventListener('pointermove', (evt) => {
			if (drag) {
				this.setFraction(
					side,
					fractionFromDrag(
						drag.start,
						evt.clientX - drag.x,
						drag.total,
						side
					)
				);
			}
		});
		const endDrag = async () => {
			if (drag) {
				drag = null;
				divider.removeClass('is-dragging');
				await this.plugin.saveSettings();
			}
		};
		divider.addEventListener('pointerup', endDrag);
		divider.addEventListener('pointercancel', endDrag);

		divider.addEventListener('keydown', (evt) => {
			// the right-hand divider grows its list when moved left
			const grow = side === 'left' ? 'ArrowRight' : 'ArrowLeft';
			const shrink = side === 'left' ? 'ArrowLeft' : 'ArrowRight';
			if (evt.key === grow || evt.key === shrink) {
				const step = evt.key === grow ? KEY_STEP : -KEY_STEP;
				this.setFraction(side, this.getFraction(side) + step);
				evt.preventDefault();
			}
		});
		// settings are saved once the key is released, not on every repeat
		divider.addEventListener('keyup', async (evt) => {
			if (evt.key === 'ArrowLeft' || evt.key === 'ArrowRight') {
				await this.plugin.saveSettings();
			}
		});

		divider.addEventListener('dblclick', async () => {
			this.plugin.settings.leftPaneFraction = DEFAULT_PANE_FRACTION;
			this.plugin.settings.rightPaneFraction = DEFAULT_PANE_FRACTION;
			this.applyFractions();
			await this.plugin.saveSettings();
		});
		return divider;
	}

	/** The saved fraction of the modal that one version list takes. */
	private getFraction(side: PaneSide): number {
		const { leftPaneFraction, rightPaneFraction } = this.plugin.settings;
		return side === 'left' ? leftPaneFraction : rightPaneFraction;
	}

	/**
	 * Sets one list's fraction, limited so the other list and the diff pane
	 * keep their minimum sizes, and updates the layout. Saving is left to the
	 * caller so a drag doesn't write the settings file on every pointer move.
	 */
	private setFraction(side: PaneSide, fraction: number): void {
		const settings = this.plugin.settings;
		const other = this.getFraction(side === 'left' ? 'right' : 'left');
		const wanted = capForPair(fraction, other);
		const pair =
			side === 'left'
				? clampFractions(wanted, other)
				: clampFractions(other, wanted);
		settings.leftPaneFraction = pair.left;
		settings.rightPaneFraction = pair.right;
		this.applyFractions();
	}

	/**
	 * Sizes the two version lists from the saved fractions. The diff pane is
	 * not set explicitly: it grows to fill what the lists leave over.
	 */
	protected applyFractions(): void {
		const { leftPaneFraction, rightPaneFraction } = this.plugin.settings;
		this.leftHistory[0].style.flex = `0 0 ${leftPaneFraction * 100}%`;
		this.rightHistory[0].style.flex = `0 0 ${rightPaneFraction * 100}%`;
		this.dividers.left?.setAttr(
			'aria-valuenow',
			String(Math.round(leftPaneFraction * 100))
		);
		this.dividers.right?.setAttr(
			'aria-valuenow',
			String(Math.round(rightPaneFraction * 100))
		);
	}

	public makeMoreGeneralHtml(): void {
		// highlight initial two versions
		this.rightVList[0].html.addClass('is-active');
		this.leftVList[1].html.addClass('is-active');
		// keep track of highlighted versions
		this.rightActive = 0;
		this.leftActive = 1;
	}

	public async generateVersionListener(
		div: HTMLDivElement,
		currentVList: vItem[],
		currentActive: number,
		left: boolean = false
	): Promise<vItem> {
		// the exact return type depends on the type of currentVList, it is either vSyncItem or vRecoveryItem
		// formerly active left/right version
		const currentSideOldVersion = currentVList[currentActive];
		// get the HTML of the new version to set it active
		const idx = Number(div.id);
		const clickedEl: vItem = currentVList[idx];
		div.addClass('is-active');
		if (left) {
			this.leftActive = idx;
		} else {
			this.rightActive = idx;
		}
		// make old not active
		if (Number.parseInt(currentSideOldVersion.html.id) !== idx) {
			currentSideOldVersion.html.classList.remove('is-active');
		}
		return clickedEl;
	}
}
