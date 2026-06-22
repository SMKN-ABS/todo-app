const addTodo = ({ input, todos }) => (input.trim()
	? {
		input: '',
		todos: [
			...todos,
			{
				id: Date.now() + Math.random(),
				text: input.trim(),
				completed: false,
			},
		],
	}
	: { input, todos });

const deleteTodo = ({ input, todos }, id) => ({
	input: input,
	todos: todos.filter((todo) => todo.id !== id),
});

const toggleTodo = ({ input, todos }, id) => ({
	input: input,
	todos: todos.map((todo) => (todo.id === id
		? { ...todo, completed: !todo.completed }
		: todo)),
});

const actions = {
	addTodo,
	deleteTodo,
	toggleTodo,
};

export default actions;
