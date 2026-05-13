'use client';

import { useState, useEffect } from 'react';
import { charactersApi, locationsApi, plotLinesApi, conflictsApi } from '@/lib/api';
import type { SidebarView, Character, Location, PlotLine, Conflict } from '@/lib/types';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';

interface EntityEditDialogsProps {
  editType: SidebarView | null;
  editEntity: Character | Location | PlotLine | Conflict | null;
  onClose: () => void;
  onEntityUpdated: () => void;
}

export function EntityEditDialogs({ editType, editEntity, onClose, onEntityUpdated }: EntityEditDialogsProps) {
  const [saving, setSaving] = useState(false);

  // Character fields
  const [charName, setCharName] = useState('');
  const [charDesc, setCharDesc] = useState('');
  const [charMotivation, setCharMotivation] = useState('');
  const [charTraits, setCharTraits] = useState('');
  const [charRole, setCharRole] = useState('supporting');
  const [charColor, setCharColor] = useState('#f59e0b');
  // Location fields
  const [locName, setLocName] = useState('');
  const [locDesc, setLocDesc] = useState('');
  // PlotLine fields
  const [plName, setPlName] = useState('');
  const [plDesc, setPlDesc] = useState('');
  const [plStatus, setPlStatus] = useState('active');
  const [plColor, setPlColor] = useState('#10b981');
  // Conflict fields
  const [confDesc, setConfDesc] = useState('');
  const [confType, setConfType] = useState('external');
  const [confStatus, setConfStatus] = useState('unresolved');

  // Pre-populate fields when entity changes
  useEffect(() => {
    if (!editEntity || !editType) return;

    switch (editType) {
      case 'characters': {
        const char = editEntity as Character;
        setCharName(char.name || '');
        setCharDesc(char.description || '');
        setCharMotivation(char.motivation || '');
        setCharTraits(char.traits || '');
        setCharRole(char.role || 'supporting');
        setCharColor(char.color || '#f59e0b');
        break;
      }
      case 'locations': {
        const loc = editEntity as Location;
        setLocName(loc.name || '');
        setLocDesc(loc.description || '');
        break;
      }
      case 'plotlines': {
        const pl = editEntity as PlotLine;
        setPlName(pl.name || '');
        setPlDesc(pl.description || '');
        setPlStatus(pl.status || 'active');
        setPlColor(pl.color || '#10b981');
        break;
      }
      case 'conflicts': {
        const conf = editEntity as Conflict;
        setConfDesc(conf.description || '');
        setConfType(conf.type || 'external');
        setConfStatus(conf.status || 'unresolved');
        break;
      }
    }
  }, [editEntity, editType]);

  const handleClose = () => {
    onClose();
  };

  const handleSave = async () => {
    if (!editEntity || !editType) return;

    setSaving(true);
    try {
      switch (editType) {
        case 'characters':
          if (!charName.trim()) return;
          await charactersApi.update(editEntity.id, {
            name: charName.trim(),
            description: charDesc.trim(),
            motivation: charMotivation.trim(),
            traits: charTraits.trim(),
            role: charRole,
            color: charColor,
            source: "author",
          });
          toast.success(`Персонаж "${charName}" обновлён`);
          break;
        case 'locations':
          if (!locName.trim()) return;
          await locationsApi.update(editEntity.id, {
            name: locName.trim(),
            description: locDesc.trim(),
            source: "author",
          });
          toast.success(`Локация "${locName}" обновлена`);
          break;
        case 'plotlines':
          if (!plName.trim()) return;
          await plotLinesApi.update(editEntity.id, {
            name: plName.trim(),
            description: plDesc.trim(),
            status: plStatus,
            color: plColor,
            source: "author",
          });
          toast.success(`Сюжетная линия "${plName}" обновлена`);
          break;
        case 'conflicts':
          if (!confDesc.trim()) return;
          await conflictsApi.update(editEntity.id, {
            description: confDesc.trim(),
            type: confType,
            status: confStatus,
            source: "author",
          });
          toast.success('Конфликт обновлён');
          break;
      }
      onEntityUpdated();
      handleClose();
    } catch (err) {
      console.error('Failed to update entity:', err);
      toast.error('Ошибка сохранения');
    } finally {
      setSaving(false);
    }
  };

  const isOpen = editType !== null && editType !== 'chapters' && editEntity !== null;

  return (
    <>
      {/* Character Edit Dialog */}
      <Dialog open={editType === 'characters' && !!editEntity} onOpenChange={(open) => !open && handleClose()}>
        <DialogContent>
          <DialogHeader><DialogTitle>Редактировать персонажа</DialogTitle></DialogHeader>
          <div className="space-y-3 mt-4">
            <div>
              <Label>Имя</Label>
              <Input placeholder="Имя персонажа" value={charName} onChange={(e) => setCharName(e.target.value)} />
            </div>
            <div>
              <Label>Описание</Label>
              <Textarea placeholder="Внешность, характер..." value={charDesc} onChange={(e) => setCharDesc(e.target.value)} rows={2} />
            </div>
            <div>
              <Label>Мотивация</Label>
              <Input placeholder="Чего хочет этот персонаж?" value={charMotivation} onChange={(e) => setCharMotivation(e.target.value)} />
            </div>
            <div>
              <Label>Черты характера</Label>
              <Input placeholder="Упрямый, добрый, хитрый..." value={charTraits} onChange={(e) => setCharTraits(e.target.value)} />
            </div>
            <div className="flex gap-3">
              <div className="flex-1">
                <Label>Роль</Label>
                <Select value={charRole} onValueChange={setCharRole}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="protagonist">Протагонист</SelectItem>
                    <SelectItem value="antagonist">Антагонист</SelectItem>
                    <SelectItem value="supporting">Второстепенный</SelectItem>
                    <SelectItem value="minor">Эпизодический</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Цвет</Label>
                <input type="color" value={charColor} onChange={(e) => setCharColor(e.target.value)} className="w-10 h-10 rounded cursor-pointer" />
              </div>
            </div>
            <Button onClick={handleSave} disabled={!charName.trim() || saving} className="w-full bg-amber-600 hover:bg-amber-700 text-white">
              {saving ? 'Сохранение...' : 'Сохранить'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Location Edit Dialog */}
      <Dialog open={editType === 'locations' && !!editEntity} onOpenChange={(open) => !open && handleClose()}>
        <DialogContent>
          <DialogHeader><DialogTitle>Редактировать локацию</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <Label>Название</Label>
              <Input placeholder="Старый замок, Тёмный лес..." value={locName} onChange={(e) => setLocName(e.target.value)} />
            </div>
            <div>
              <Label>Описание</Label>
              <Textarea placeholder="Описание локации..." value={locDesc} onChange={(e) => setLocDesc(e.target.value)} rows={3} />
            </div>
            <Button onClick={handleSave} disabled={!locName.trim() || saving} className="w-full bg-amber-600 hover:bg-amber-700 text-white">
              {saving ? 'Сохранение...' : 'Сохранить'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* PlotLine Edit Dialog */}
      <Dialog open={editType === 'plotlines' && !!editEntity} onOpenChange={(open) => !open && handleClose()}>
        <DialogContent>
          <DialogHeader><DialogTitle>Редактировать сюжетную линию</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <Label>Название</Label>
              <Input placeholder="Охота за артефактом..." value={plName} onChange={(e) => setPlName(e.target.value)} />
            </div>
            <div>
              <Label>Описание</Label>
              <Textarea placeholder="Описание сюжетной линии..." value={plDesc} onChange={(e) => setPlDesc(e.target.value)} rows={3} />
            </div>
            <div className="flex gap-3">
              <div className="flex-1">
                <Label>Статус</Label>
                <Select value={plStatus} onValueChange={setPlStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Активна</SelectItem>
                    <SelectItem value="resolved">Разрешена</SelectItem>
                    <SelectItem value="abandoned">Заброшена</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Цвет</Label>
                <input type="color" value={plColor} onChange={(e) => setPlColor(e.target.value)} className="w-10 h-10 rounded cursor-pointer" />
              </div>
            </div>
            <Button onClick={handleSave} disabled={!plName.trim() || saving} className="w-full bg-amber-600 hover:bg-amber-700 text-white">
              {saving ? 'Сохранение...' : 'Сохранить'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Conflict Edit Dialog */}
      <Dialog open={editType === 'conflicts' && !!editEntity} onOpenChange={(open) => !open && handleClose()}>
        <DialogContent>
          <DialogHeader><DialogTitle>Редактировать конфликт</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <Label>Описание конфликта</Label>
              <Textarea placeholder="Между кем и кем, из-за чего..." value={confDesc} onChange={(e) => setConfDesc(e.target.value)} rows={3} />
            </div>
            <div className="flex gap-3">
              <div className="flex-1">
                <Label>Тип</Label>
                <Select value={confType} onValueChange={setConfType}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="internal">Внутренний</SelectItem>
                    <SelectItem value="external">Внешний</SelectItem>
                    <SelectItem value="interpersonal">Межличностный</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1">
                <Label>Статус</Label>
                <Select value={confStatus} onValueChange={setConfStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unresolved">Не разрешён</SelectItem>
                    <SelectItem value="resolved">Разрешён</SelectItem>
                    <SelectItem value="abandoned">Заброшен</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Button onClick={handleSave} disabled={!confDesc.trim() || saving} className="w-full bg-amber-600 hover:bg-amber-700 text-white">
              {saving ? 'Сохранение...' : 'Сохранить'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
