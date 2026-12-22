import { GlassSurface } from '@/components/ui/glass-surface';
import { SwipeRow } from '@/components/ui/swipe-row';
import { Layout } from '@/constants/theme';
import type { SwipeSide } from '@/utils/swipe';

import { TodoRow } from './todo-row';
import type { Todo } from '../../../domain/todos';
import { DragRow } from '../drag/drag-row';

export type TodoActions = {
  onToggleTodo: (todo: Todo, done: boolean) => void;
  onEditTodo: (id: string) => void;
  onDeleteTodo: (todo: Todo) => void;
  onMove: (key: string, delta: -1 | 1) => void;
  onSwipe: (key: string, side: SwipeSide | null) => void;
};

type Props = {
  todo: Todo;
  openSide: SwipeSide | null;
  swipes: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  actions: TodoActions;
};

/** A to-do's row with its swipe buttons and its drag. */
export function TodoItem({ todo, openSide, swipes, canMoveUp, canMoveDown, actions }: Props) {
  const key = `todo-${todo.id}`;
  const toggle = (done: boolean) => actions.onToggleTodo(todo, done);
  const edit = () => actions.onEditTodo(todo.id);
  const remove = () => actions.onDeleteTodo(todo);
  return (
    <DragRow
      dragKey={key}
      timeOfDay={todo.timeOfDay}
      ghost={() => (
        <GlassSurface kind="glass" radius={Layout.radius.row}>
          <TodoRow todo={todo} onToggle={toggle} />
        </GlassSurface>
      )}>
      <SwipeRow
        open={openSide}
        onOpenChange={(side) => actions.onSwipe(key, side)}
        onEdit={edit}
        onArchive={remove}
        archiveLabel="Delete"
        enabled={swipes}
        name={todo.title}
        testID={`habits-swipe-todo-${todo.id}`}>
        <TodoRow
          todo={todo}
          onToggle={toggle}
          onEdit={edit}
          onDelete={remove}
          onMoveUp={canMoveUp ? () => actions.onMove(key, -1) : undefined}
          onMoveDown={canMoveDown ? () => actions.onMove(key, 1) : undefined}
        />
      </SwipeRow>
    </DragRow>
  );
}
