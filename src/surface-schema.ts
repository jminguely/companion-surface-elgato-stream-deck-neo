import { assertNever, SurfaceSchemaLayoutDefinition } from '@companion-surface/base'
import { getControlId } from './util.js'
import {
	DeviceModelId,
	Dimension,
	StreamDeckControlDefinition,
	StreamDeckLcdSegmentControlDefinition,
	type StreamDeck,
} from '@elgato-stream-deck/node'

export function createSurfaceSchema(deck: StreamDeck): SurfaceSchemaLayoutDefinition {
	const surfaceLayout: SurfaceSchemaLayoutDefinition = {
		stylePresets: {
			default: {
				// Ignore default, as it is hard to translate into for our existing layout
			},
			empty: {},
			rgb: { colors: 'hex' },
		},
		controls: {},
	}

	for (const control of deck.CONTROLS) {
		const controlId = getControlId(control)
		switch (control.type) {
			case 'button':
				switch (control.feedbackType) {
					case 'none':
						surfaceLayout.controls[controlId] = {
							row: control.row,
							column: control.column,
							stylePreset: 'empty',
						}
						break
					case 'lcd': {
						const presetId = `btn_${control.pixelSize.width}x${control.pixelSize.height}`
						if (!surfaceLayout.stylePresets[presetId]) {
							surfaceLayout.stylePresets[presetId] = {
								bitmap: {
									w: control.pixelSize.width,
									h: control.pixelSize.height,
									format: 'rgb',
								},
							}
						}
						surfaceLayout.controls[controlId] = {
							row: control.row,
							column: control.column,
							stylePreset: presetId,
						}
						break
					}
					case 'rgb':
						surfaceLayout.controls[controlId] = {
							row: control.row,
							column: control.column,
							stylePreset: 'rgb',
						}
						break
					default:
						assertNever(control)
						break
				}
				break
			case 'encoder':
				// Note: treat the galleon k100 led ring as a single color for now
				if (control.hasLed || control.ledRingSteps > 0) {
					surfaceLayout.controls[controlId] = {
						row: control.row,
						column: control.column,
						stylePreset: 'rgb',
					}
				} else {
					surfaceLayout.controls[controlId] = {
						row: control.row,
						column: control.column,
						stylePreset: 'empty',
					}
				}
				// Future: proper LED ring
				break
			case 'lcd-segment': {
				const { columns, pixelSize } = getLcdCellSize(deck.MODEL, deck.CONTROLS, control)

				if (columns.length === 0) break

				if (deck.MODEL === DeviceModelId.NEO) {
					// Neo: LCD is driven by transfer variables, just register the cell as empty
					for (const i of columns) {
						const controlId = getControlId(control, i)
						surfaceLayout.controls[controlId] = {
							row: control.row,
							column: control.column + i,
							stylePreset: 'empty',
						}
					}
				} else {
					const presetId = `lcd_${pixelSize.width}x${pixelSize.height}`
					if (!surfaceLayout.stylePresets[presetId]) {
						surfaceLayout.stylePresets[presetId] = {
							bitmap: {
								w: pixelSize.width,
								h: pixelSize.height,
								format: 'rgb',
							},
						}
					}

					for (const i of columns) {
						const controlId = getControlId(control, i)
						surfaceLayout.controls[controlId] = {
							row: control.row,
							column: control.column + i,
							stylePreset: presetId,
						}
					}
				}

				break
			}
			default:
				assertNever(control)
				break
		}
	}

	return surfaceLayout
}

export function getLcdCellSize(
	model: DeviceModelId,
	allControls: Readonly<StreamDeckControlDefinition[]>,
	control: StreamDeckLcdSegmentControlDefinition,
): {
	columns: number[]
	pixelSize: Dimension
} {
	if (model === DeviceModelId.GALLEON_K100) {
		return {
			columns: [0, 2],
			pixelSize: {
				width: control.pixelSize.width / 2,
				height: control.pixelSize.height,
			},
		}
	} else if (model === DeviceModelId.NEO) {
		// Neo has one physical infobar, but presses map to multiple virtual columns.
		// Register all column offsets so side actions (eg next/previous page) can be assigned.
		const columns = Array.from({ length: control.columnSpan }, (_, i) => i)
		const cellWidth =
			columns.length > 0 ? Math.floor(control.pixelSize.width / columns.length) : control.pixelSize.width
		return {
			columns,
			pixelSize: {
				width: cellWidth,
				height: control.pixelSize.height,
			},
		}
	} else {
		return {
			columns: allControls.filter((c) => c.type === 'encoder').map((e) => e.column),
			pixelSize: {
				width: control.pixelSize.height, // Future: Support non-square segments
				height: control.pixelSize.height,
			},
		}
	}
}
