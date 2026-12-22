import { useState } from 'react';
import { Pressable } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FormError } from '@/components/ui/form-error';
import { Chips, Field, Group } from '@/components/ui/form-fields';
import { SaveButton } from '@/components/ui/save-button';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { useThemeName } from '@/hooks/use-theme';
import { goBack } from '@/utils/navigation';

import { CardFace } from './card-face';
import { CardScanner } from './card-scanner';
import { WalletScreen } from './wallet-screen';
import { type CardDraft, useCards } from '../../data/queries';
import { guess, problem } from '../../domain/barcodes';
import { type CardBrand, cardLook, recognizeCard, suggestBrands } from '../../domain/card-brands';
import { cardColor, cardColorKeys, defaultCardColor } from '../../domain/card-colors';
import {
  type CardFormat,
  drawableFormats,
  formatLabel,
  isDrawable,
} from '../../domain/card-format';

const formatOptions = (qrFirst: boolean) =>
  [...drawableFormats]
    .sort((a, b) => Number(qrFirst && b === 'QR_CODE') - Number(qrFirst && a === 'QR_CODE'))
    .map((value) => ({ value, label: formatLabel(value) }));

type Saving = { onSuccess: () => void; onError: () => void };

type Props = {
  /** Prefix of the screen's test ids. */
  id: string;
  title: string;
  /** The saved card being changed; without one the form starts with the camera. */
  card?: {
    id: string;
    name: string;
    number: string;
    format: CardFormat;
    color: string;
    note: string;
  };
  isSaving: boolean;
  onSave: (draft: CardDraft, saving: Saving) => void;
};

/** A card's number, barcode type, name, color and note: for a new card and for a saved one. */
export function CardForm({ id, title, card, isSaving, onSave }: Props) {
  const scheme = useThemeName();
  const cards = useCards().data;
  // The camera is open from the start: scanning is the way in, typing the way out.
  const [scanning, setScanning] = useState(card === undefined);
  const [number, setNumber] = useState(card?.number ?? '');
  const [chosen, setChosen] = useState<CardFormat | null>(card?.format ?? null);
  // A type the user picked (or saved) stays while the number is typed; one from a scan does not.
  const [picked, setPicked] = useState(card !== undefined);
  const [name, setName] = useState(card?.name ?? '');
  const [color, setColor] = useState<string>(card?.color ?? defaultCardColor);
  const [note, setNote] = useState(card?.note ?? '');
  // The program the scan pointed at: it brings its own face, so the color does not apply.
  const [recognised, setRecognised] = useState<CardBrand | null>(null);
  const [scannedQr, setScannedQr] = useState(false);
  // A scanned type Hive cannot draw (PDF417, Aztec, Data Matrix).
  const [unsupported, setUnsupported] = useState<CardFormat | null>(null);
  // The number and name fields stay out of the way until they are needed: when the user chooses
  // to type, or when a scan did not tell which program the card is.
  const [typing, setTyping] = useState(card !== undefined);
  const [scanned, setScanned] = useState(false);
  const [failed, setFailed] = useState(false);
  const leave = useConfirmDiscard({ number, chosen, name, color, note });
  const showName = typing || (scanned && recognised === null);
  // A scan tells the barcode type, and a known program brings its own colors; ask only for the rest.
  const showFormat = typing || (scanned && chosen === null);
  const showColor = typing || (scanned && recognised === null);

  const format = chosen ?? guess(number);
  const issue = number.trim() ? problem(number, format) : null;
  const suggestions = suggestBrands(name).filter((b) => b.name !== name.trim());
  const twin = number.trim()
    ? cards?.find((c) => c.number.trim() === number.trim() && c.id !== card?.id)
    : undefined;
  // Another type than the card's own is saved only when the user chose it, never silently.
  const typeKnown = unsupported === null || picked;
  const canSave =
    name.trim().length > 0 && number.trim().length > 0 && !issue && typeKnown && !isSaving;

  const guard = useSubmitGuard();
  const save = () => {
    if (!canSave) return;
    setFailed(false);
    guard((release) =>
      onSave(
        { name, number, format, color, note },
        {
          onSuccess: () => leave(() => goBack()),
          onError: () => {
            release();
            setFailed(true);
          },
        },
      ),
    );
  };

  const readCard = (data: string, type: CardFormat | null) => {
    const drawable = type !== null && isDrawable(type);
    setNumber(data);
    setChosen(drawable ? type : null);
    setPicked(false);
    setUnsupported(type !== null && !drawable ? type : null);
    setScannedQr(type === 'QR_CODE');
    const brand = recognizeCard(data);
    setRecognised(brand);
    // A saved card keeps the name its owner gave it.
    if (brand && !card) setName(brand.name);
    setScanned(true);
    setScanning(false);
  };

  return (
    <WalletScreen
      id={id}
      title={title}
      error={failed ? 'The card was not saved. Try again.' : null}
      trailing={<SaveButton disabled={!canSave} onPress={save} testID="wallet-card-save" />}>
      {scanning ? (
        <CardScanner
          onScanned={readCard}
          onClose={() => {
            setScanning(false);
            setTyping(true);
          }}
        />
      ) : (
        <>
          <Pressable
            role="button"
            aria-label="Scan the card again"
            onPress={() => setScanning(true)}
            testID="wallet-card-preview">
            <CardFace
              look={cardLook(recognised?.name ?? name, cardColor(color, scheme))}
              name={name.trim() || 'Card name'}
            />
          </Pressable>
          <ThemedText type="hint" testID="wallet-card-rescan-hint">
            Tap the card to scan it again.
          </ThemedText>
        </>
      )}
      {unsupported ? (
        <FormError
          message={`This is a ${formatLabel(unsupported)} code, which Hive can't draw yet. Pick another barcode type only if the shop says it takes one; otherwise keep the card itself.`}
          testID="wallet-card-unsupported"
        />
      ) : null}
      {typing || showName ? (
        <Group>
          {typing ? (
            <Field
              label="Card number"
              value={number}
              onChangeText={(text) => {
                setNumber(text);
                if (!picked) setChosen(null);
                setUnsupported(null);
                setScannedQr(false);
                setRecognised(null);
              }}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="Number under the barcode"
              // A QR card holds a whole link.
              maxLength={1000}
              testID="wallet-card-number"
            />
          ) : null}
          {showName ? (
            <Field
              label="Name"
              value={name}
              onChangeText={setName}
              placeholder="Shop or brand"
              autoCorrect={false}
              maxLength={40}
              testID="wallet-card-name"
            />
          ) : null}
        </Group>
      ) : null}
      {issue ? (
        <ThemedText role="alert" themeColor="danger" testID="wallet-card-problem">
          {issue}
        </ThemedText>
      ) : null}
      {twin ? (
        <ThemedText role="status" type="hint" testID="wallet-card-duplicate">
          {`This number is already saved as ${twin.name}.`}
        </ThemedText>
      ) : null}
      {showName && suggestions.length > 0 ? (
        <Group title="Suggestions">
          <Chips
            label="Suggestions"
            options={suggestions.map(({ name: value }) => ({ value, label: value }))}
            value={name}
            onChange={setName}
            idPrefix="wallet-card-suggestion"
          />
        </Group>
      ) : null}
      {showFormat ? (
        <Group title="Barcode type">
          <Chips
            label="Barcode type"
            options={formatOptions(scannedQr)}
            value={format}
            onChange={(value) => {
              setChosen(value);
              setPicked(true);
            }}
            idPrefix="wallet-card-format"
          />
        </Group>
      ) : null}
      {showColor ? (
        <Group title="Color">
          <Chips
            label="Color"
            options={cardColorKeys.map((value) => ({ value, label: value }))}
            value={color}
            onChange={setColor}
            idPrefix="wallet-card-color"
          />
        </Group>
      ) : null}
      {recognised ? (
        <ThemedText type="hint" testID="wallet-card-recognised">
          {`Recognised: ${recognised.name}. It uses its own colors.`}
        </ThemedText>
      ) : null}
      <Group>
        <Field
          label="Note"
          value={note}
          onChangeText={setNote}
          multiline
          testID="wallet-card-note"
        />
      </Group>
    </WalletScreen>
  );
}
