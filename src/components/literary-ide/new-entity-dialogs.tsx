'use client';

import { useState } from 'react';
import { chaptersApi, charactersApi, locationsApi, plotLinesApi, conflictsApi } from '@/lib/api';
import type { SidebarView } from '@/lib/types';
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
import { useAppStore } from '@/lib/store';
import { toast } from 'sonner';

interface NewEntityDialogsProps {
  projectId: string;
  onEntityCreated: () => void;
  dialogType: SidebarView | null;
  onClose: () => void;
}

export function NewEntityDialogs({ projectId, onEntityCreated, dialogType, onClose }: NewEntityDialogsProps) {
  const [creating, setCreating] = useState(false);

  // Chapter fields
  const [chapterTitle, setChapterTitle] = useState('');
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

  const resetFields = () => {
    setChapterTitle('');
    setCharName(''); setCharDesc(''); setCharMotivation(''); setCharTraits(''); setCharRole('supporting'); setCharColor('#f59e0b');
    setLocName(''); setLocDesc('');
    setPlName(''); setPlDesc(''); setPlStatus('active'); setPlColor('#10b981');
    setConfDesc(''); setConfType('external'); setConfStatus('unresolved');
  };

  const handleClose = () => {
    resetFields();
    onClose();
  };

  const handleCreate = async () => {
    setCreating(true);
    try {
      switch (dialogType) {
        case 'chapters':
          if (!chapterTitle.trim()) return;
          const chapter = await chaptersApi.create(projectId, { title: chapterTitle.trim() });
          useAppStore.getState().setCurrentChapterId(chapter.id);
          toast.success(`Глава "${chapterTitle}" создана`);
          break;
        case 'characters':
          if (!charName.trim()) return;
          await charactersApi.create(projectId, {
            name: charName.trim(),
            description: charDesc.trim(),
            motivation: charMotivation.trim(),
            traits: charTraits.trim(),
            role: charRole,
            color: charColor,
          });
          toast.success(`Персонаж "${charName}" создан`);
          break;
        case 'locations':
          if (!locName.trim()) return;
          await locationsApi.create(projectId, {
            name: locName.trim(),
            description: locDesc.trim(),
          });
          toast.success(`Локация "${locName}" создана`);
          break;
        case 'plotlines':
          if (!plName.trim()) return;
          await plotLinesApi.create(projectId, {
            name: plName.trim(),
            description: plDesc.trim(),
            status: plStatus,
            color: plColor,
          });
          toast.success(`Сюжетная линия "${plName}" создана`);
          break;
        case 'conflicts':
          if (!confDesc.trim()) return;
          await conflictsApi.create(projectId, {
            description: confDesc.trim(),
            type: confType,
            status: confStatus,
          });
          toast.success('Конфликт создан');
          break;
      }
      onEntityCreated();
      handleClose();
    } catch (err) {
      console.error('Failed to create entity:', err);
      toast.error('Ошибка создания');
    } finally {
      setCreating(false);
    }
  };

  return (
    <>
      {/* Chapter Dialog */}
      <Dialog open={dialogType === 'chapters'} onOpenChange={(open) => !open && handleClose()}>
        <DialogContent>
          <DialogHeader><DialogTitle>Новая глава</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <Label>Название</Label>
              <Input
                placeholder="Глава 1. Начало..."
                value={chapterTitle}
                onChange={(e) => setChapterTitle(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
                autoFocus
              />
            </div>
            <Button onClick={handleCreate} disabled={!chapterTitle.trim() || creating} className="w-full bg-amber-600 hover:bg-amber-700 text-white">
              {creating ? 'Создание...' : 'Создать главу'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Character Dialog */}
      <Dialog open={dialogType === 'characters'} onOpenChange={(open) => !open && handleClose()}>
        <DialogContent>
          <DialogHeader><DialogTitle>Новый персонаж</DialogTitle></DialogHeader>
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
            <Button onClick={handleCreate} disabled={!charName.trim() || creating} className="w-full bg-amber-600 hover:bg-amber-700 text-white">
              {creating ? 'Создание...' : 'Создать персонаж'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Location Dialog */}
      <Dialog open={dialogType === 'locations'} onOpenChange={(open) => !open && handleClose()}>
        <DialogContent>
          <DialogHeader><DialogTitle>Новая локация</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <Label>Название</Label>
              <Input placeholder="Старый замок, Тёмный лес..." value={locName} onChange={(e) => setLocName(e.target.value)} />
            </div>
            <div>
              <Label>Описание</Label>
              <Textarea placeholder="Описание локации..." value={locDesc} onChange={(e) => setLocDesc(e.target.value)} rows={3} />
            </div>
            <Button onClick={handleCreate} disabled={!locName.trim() || creating} className="w-full bg-amber-600 hover:bg-amber-700 text-white">
              {creating ? 'Создание...' : 'Создать локацию'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* PlotLine Dialog */}
      <Dialog open={dialogType === 'plotlines'} onOpenChange={(open) => !open && handleClose()}>
        <DialogContent>
          <DialogHeader><DialogTitle>Новая сюжетная линия</DialogTitle></DialogHeader>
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
            <Button onClick={handleCreate} disabled={!plName.trim() || creating} className="w-full bg-amber-600 hover:bg-amber-700 text-white">
              {creating ? 'Создание...' : 'Создать линию'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Conflict Dialog */}
      <Dialog open={dialogType === 'conflicts'} onOpenChange={(open) => !open && handleClose()}>
        <DialogContent>
          <DialogHeader><DialogTitle>Новый конфликт</DialogTitle></DialogHeader>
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
            <Button onClick={handleCreate} disabled={!confDesc.trim() || creating} className="w-full bg-amber-600 hover:bg-amber-700 text-white">
              {creating ? 'Создание...' : 'Создать конфликт'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
