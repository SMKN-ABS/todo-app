import React, { useState } from 'react';
import './App.scss';
import actions from './actions';
import config from './config';
import initialState from './state';

const TodoInput = ({ input, onAdd, onChange }) => <div className="todoInput">
	<input
		onChange={ onChange }
		placeholder={ config.placeholder }
		value={ input }
	/>
	<button onClick={ onAdd }>Add</button>
</div>;

const TodoList = ({ onDelete, onToggle, todos }) => <ul className="todoList">
	{ todos.map((todo) => {
		const className = todo.completed ? 'completed' : '';

		return <li key={ todo.id } className={ className }>
			<label>
				<input
					checked={ todo.completed }
					onChange={ () => onToggle(todo.id) }
					type="checkbox"
				/>
				<span>{ todo.text }</span>
			</label>
			<button onClick={ () => onDelete(todo.id) }>Delete</button>
		</li>;
	}) }
</ul>;

const App = () => {
	const [state, setState] = useState(initialState);
	const { input, todos } = state;
	const onAdd = () => setState(actions.addTodo(state));
	const onDelete = (id) => setState(actions.deleteTodo(state, id));
	const onToggle = (id) => setState(actions.toggleTodo(state, id));
	const onChange = ({ target: { value }}) => setState({
		...state,
		input: value.slice(0, config.maxInputLength),
	});

	return <div className="App">
		<h1>To-Do App</h1>
		<TodoInput input={ input } onAdd={ onAdd } onChange={ onChange }/>
		<p>Total tasks: { todos.length }</p>
		<TodoList onDelete={ onDelete } onToggle={ onToggle } todos={ todos }/>
	</div>;
};

export default App;
